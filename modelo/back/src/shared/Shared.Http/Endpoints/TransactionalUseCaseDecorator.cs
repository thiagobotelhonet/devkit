using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;
using Microsoft.EntityFrameworkCore.Storage;
using Shared.Contracts.Common;
using Shared.Contracts.Tenancy;
using Shared.Data.Transactions;
using Shared.Kernel.Results;
using Shared.Kernel.Tenancy;

namespace Shared.Http.Endpoints;

/// <summary>Retry da unidade completa com escopo novo e prova de commit, antes de qualquer leitura de negócio.</summary>
internal sealed class TransactionalUseCaseDecorator<TRequest, TResponse>(
    IServiceScopeFactory scopeFactory, Type useCaseType, Type contextType, ConsistencyKey consistencyKey,
    IOptions<CommandTransactionOptions> options,
    ILogger<TransactionalUseCaseDecorator<TRequest, TResponse>> logger) : IUseCase<TRequest, TResponse>
{
    public async Task<Result<TResponse>> HandleAsync(TRequest request, CancellationToken cancellationToken)
    {
        var operationId = Guid.CreateVersion7();
        Activity.Current?.SetTag("operation.id", operationId.ToString());
        var cfg = options.Value;
        // Resolvida uma vez: todas as tentativas e a verificação de commit usam a mesma trava.
        var lockId = ConsistencyKey.LockIdOf(consistencyKey.Resolve(request));
        for (var attempt = 1; ; attempt++)
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var db = (DbContext)scope.ServiceProvider.GetRequiredService(contextType);
            var observer = scope.ServiceProvider.GetRequiredService<ICommandTransactionObserver>();
            IDbContextTransaction? transaction = null;
            Result<TResponse>? result = null;
            var committing = false;
            try
            {
                transaction = await db.Database.BeginTransactionAsync(cancellationToken);
                var lockTimeout = $"{cfg.LockTimeoutSeconds}s";
                await db.Database.ExecuteSqlInterpolatedAsync($"SELECT set_config('lock_timeout', {lockTimeout}, true)", cancellationToken);
                await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({lockId})", cancellationToken);
                var member = await ResolveTenantMemberAsync(scope.ServiceProvider, cancellationToken);
                if (member.Denied)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return AuthorizationErrors.ResourceDenied;
                }
                // O membro resolvido sob a trava é o que vale para a policy: o publicado na entrada veio de uma
                // consulta fora da trava. Escopo aninhado, restaurado no Dispose.
                using var memberScope = member.Reresolved is { } reresolved && Tenant.Id is { } lockedTenant
                    ? TenantContext.Use(lockedTenant, TenantOrigin.Request, reresolved)
                    : null;
                var inner = (IUseCase<TRequest, TResponse>)AuthorizedExecution.Create(scope.ServiceProvider, useCaseType, typeof(IUseCase<TRequest, TResponse>));
                result = await inner.HandleAsync(request, cancellationToken);
                if (result.IsFailure)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return result;
                }
                db.Set<CommandReceipt>().Add(new CommandReceipt { Id = operationId, CommittedAt = DateTimeOffset.UtcNow });
                await db.SaveChangesAsync(cancellationToken);
                await observer.BeforeCommitAsync(operationId, attempt, cancellationToken);
                committing = true;
                await transaction.CommitAsync(cancellationToken);
                await observer.AfterCommitAsync(operationId, attempt, cancellationToken);
                return result;
            }
            catch (Exception exception)
            {
                if (transaction is not null)
                {
                    try { await transaction.DisposeAsync(); }
                    catch (Exception) { /* A verificação abaixo usa conexão nova e a mesma trava. */ }
                    transaction = null;
                }
                if (committing && await VerifyCommittedAsync(operationId, lockId, exception))
                {
                    logger.LogWarning("Confirmação recuperada da operação {OperationId}", operationId);
                    return result!;
                }
                if (!IsTransient(exception) || attempt >= cfg.MaxAttempts || cancellationToken.IsCancellationRequested)
                    throw;
                logger.LogWarning("Reexecutando operação {OperationId}, tentativa {Attempt}, causa {ErrorType}",
                    operationId, attempt, exception.GetType().Name);
#pragma warning disable CA5394 // Jitter da nova tentativa: o número não protege nada, e prevê-lo não dá vantagem a ninguém.
                await Task.Delay(TimeSpan.FromMilliseconds(50 * attempt + Random.Shared.Next(10, 50)), cancellationToken);
#pragma warning restore CA5394
            }
            finally
            {
                if (transaction is not null) await transaction.DisposeAsync();
            }
        }
    }

    private static readonly TenantContext Tenant = new();

    /// <summary>
    /// A resolução do tenant na entrada não é prova sob concorrência: o vínculo pode ser encerrado entre ela e a trava.
    /// Comando com tenant vindo da requisição reconfere o vínculo já sob a trava (ADR-016, item 2). Comando da própria
    /// aplicação (consumidor de evento, rotina) não tem vínculo de pessoa a conferir. O encerramento do vínculo usa outra
    /// chave, então um encerramento gravado depois desta conferência e antes do commit não desfaz o comando; a
    /// requisição seguinte já é recusada.
    /// </summary>
    private static async Task<(bool Denied, Guid? Reresolved)> ResolveTenantMemberAsync(
        IServiceProvider services, CancellationToken ct)
    {
        if (Tenant.Origin != TenantOrigin.Request || Tenant.Id is not { } tenantId) return (false, null);
        var user = services.GetRequiredService<ICurrentUser>();
        var resolver = services.GetService<ITenantMembershipResolver>();
        if (resolver is null || user.Id is not { } userId) return (true, null);

        var member = await resolver.ResolveMemberAsync(userId, tenantId, ct);
        return (member is null, member);
    }

    private async Task<bool> VerifyCommittedAsync(Guid operationId, long lockId, Exception commitException)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        try
        {
            for (var verification = 0; verification < 3; verification++)
            {
                try
                {
                    await using var scope = scopeFactory.CreateAsyncScope();
                    var db = (DbContext)scope.ServiceProvider.GetRequiredService(contextType);
                    await using var proof = await db.Database.BeginTransactionAsync(timeout.Token);
                    // Aguarda a conclusão da transação anterior antes de interpretar ausência como rollback.
                    await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({lockId})", timeout.Token);
                    return await db.Set<CommandReceipt>().TagWith("Infrastructure.VerifyCommit")
                        .AsNoTracking().AnyAsync(r => r.Id == operationId, timeout.Token);
                }
                catch (Exception ex) when (IsTransient(ex) && verification < 2 && !timeout.IsCancellationRequested)
                {
                    await Task.Delay(100, timeout.Token);
                }
            }
        }
        catch (Exception)
        {
            throw new CommitOutcomeUnknownException(operationId, commitException);
        }
        throw new CommitOutcomeUnknownException(operationId, commitException);
    }

    private static bool IsTransient(Exception exception) => exception switch
    {
        NpgsqlException { IsTransient: true } => true,
        TimeoutException => true,
        DbUpdateException { InnerException: { } inner } => IsTransient(inner),
        _ => false,
    };
}
