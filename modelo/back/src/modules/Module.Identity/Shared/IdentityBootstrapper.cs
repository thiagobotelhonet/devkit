using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Module.Identity.Domain;
using Module.Identity.UseCases.RegisterUser;
using Shared.Contracts.Identity;
using Shared.Data.Transactions;
using Shared.Http.Endpoints;
using Shared.WebHost.Security;
using Shared.Contracts.Audit;
namespace Module.Identity.Shared;

/// <summary>
/// Comando de operação, não caso de uso: sem usuário autenticado nem rota HTTP. Reproduz o essencial da fronteira
/// transacional — transação, <c>lock_timeout</c> e a trava <c>"Identity"</c> dos comandos do módulo — e não repete a
/// execução: quem opera roda de novo se o comando falhar. Falha no próprio commit é conferida por conexão nova, como no
/// decorator transacional: o resultado nunca é declarado sem prova.
/// </summary>
internal sealed class IdentityBootstrapper(
    IdentityDbContext db, IOptions<OidcOptions> options, IOptions<CommandTransactionOptions> transactionOptions,
    IServiceScopeFactory scopes, TimeProvider time, IAuditActionScope auditActions) : IIdentityBootstrapper
{
    /// <summary>
    /// Mesma trava de <c>RegisterUser</c> e <c>UpdateUserAccess</c>: <c>[Command]</c> sem argumento usa o nome do módulo,
    /// com a caixa exata, como chave.
    /// </summary>
    private static readonly long LockId = CommandLocks.IdOf(IdentityDbContext.SchemaName);

    /// <exception cref="InvalidOperationException">Entrada inválida ou instalação que já tem vínculos; nada foi gravado.</exception>
    /// <exception cref="CommitOutcomeUnknownException">A confirmação falhou e não pôde ser verificada: a conta pode ter sido
    /// gravada. Quem opera confere as contas locais antes de repetir.</exception>
    public async Task<Guid> ProvisionFirstAsync(string subject, string name, string email, CancellationToken ct)
    {
        var request = new RegisterUserRequest(subject, name, email);
        var validation = await new RegisterUserValidator().ValidateAsync(request, ct);
        if (!validation.IsValid) throw new InvalidOperationException("Subject, nome ou e-mail inválido.");
        var operationId = Guid.CreateVersion7();
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var lockTimeout = $"{transactionOptions.Value.LockTimeoutSeconds}s";
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT set_config('lock_timeout', {lockTimeout}, true)", ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({LockId})", ct);
        if (await db.Users.IgnoreQueryFilters().TagWith("Identity.Bootstrap.AnyAccount").AnyAsync(ct))
            throw new InvalidOperationException("Bootstrap permitido somente em uma instalação sem vínculos. Use o endpoint administrativo.");
        // Fora de requisição não há conta autenticada: o registro sai com o autor "system", que é quem de fato agiu.
        using var auditAction = auditActions.Declare(new AuditAction(IdentityAuditActions.FirstAdministratorLinked));
        var account = User.Create(options.Value.Authority, subject, name, email);
        db.Users.Add(account);
        // Prova de commit na mesma transação, como no decorator transacional (ADR-003).
        db.Set<CommandReceipt>().Add(new CommandReceipt { Id = operationId, CommittedAt = time.GetUtcNow() });
        await db.SaveChangesAsync(ct);
        try
        {
            await transaction.CommitAsync(ct);
        }
        catch (Exception commitException) when (!ct.IsCancellationRequested)
        {
            // O servidor pode ter confirmado antes de a resposta se perder. Descarta a transação antes de verificar:
            // aberta, ela seguraria a trava que a verificação espera.
            try { await transaction.DisposeAsync(); }
            catch (Exception) { /* A verificação abaixo usa conexão nova e a mesma trava. */ }
            if (!await CommittedAsync(operationId, commitException)) throw;
        }
        return account.Id;
    }

    /// <summary>Procura a prova desta execução por conexão nova, depois de a transação anterior terminar.</summary>
    /// <exception cref="CommitOutcomeUnknownException">A verificação também falhou: não há prova nem de sucesso nem de rollback.</exception>
    private async Task<bool> CommittedAsync(Guid operationId, Exception commitException)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var proof = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            await using var transaction = await proof.Database.BeginTransactionAsync(timeout.Token);
            // A trava só é concedida quando a transação anterior termina, confirmada ou desfeita.
            await proof.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({LockId})", timeout.Token);
            return await proof.Set<CommandReceipt>().AsNoTracking().TagWith("Identity.Bootstrap.VerifyCommit")
                .AnyAsync(r => r.Id == operationId, timeout.Token);
        }
        catch (Exception)
        {
            throw new CommitOutcomeUnknownException(operationId, commitException);
        }
    }
}
