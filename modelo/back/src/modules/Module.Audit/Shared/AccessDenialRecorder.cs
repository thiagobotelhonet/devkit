using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Module.Audit.UseCases.RecordAccessDenial;
using Shared.Contracts.Security;
using Shared.Http.Endpoints;

namespace Module.Audit.Shared;

/// <summary>
/// Registra o acesso negado fora da transação de qualquer caso de uso, num escopo próprio.
/// </summary>
/// <remarks>
/// <para>
/// Antes do banco, um cache por réplica guarda até quando o registro da conta e da ação ainda vale: o instante do
/// registro que vale mais um minuto, comparado com o relógio da aplicação. Dentro da janela, a recusa não abre
/// transação. O cache é atalho; a garantia de um por minuto entre réplicas é a trava e a consulta do caso de uso
///.
/// </para>
/// <para>
/// A gravação tem teto próprio de <see cref="Timeout"/> e não usa o cancelamento da requisição: a desistência do cliente
/// não cancela o registro, e a espera pela trava não segura a resposta além do teto.
/// </para>
/// </remarks>
internal sealed class AccessDenialRecorder(IServiceScopeFactory scopes, IMemoryCache cache, TimeProvider clock) : IAccessDenialRecorder
{
    /// <summary>O teto da gravação.</summary>
    internal static readonly TimeSpan Timeout = TimeSpan.FromSeconds(2);

    /// <summary>O teto usado; só os testes o reduzem.</summary>
    internal TimeSpan TimeoutLimit { get; set; } = Timeout;

    /// <summary>
    /// A gravação em andamento por conta e ação. Recusas simultâneas da mesma chave esperam a mesma gravação, em vez de
    /// abrir cada uma o seu escopo e a sua conexão na fila da trava.
    /// </summary>
    private readonly ConcurrentDictionary<CacheKey, Lazy<Task>> inFlight = new();

    public async Task RecordAsync(AccessDenial denial, CancellationToken cancellationToken)
    {
        var key = new CacheKey(denial.UserId, denial.AttemptedAction);
        if (cache.TryGetValue(key, out DateTimeOffset validUntil) && clock.GetUtcNow() < validUntil) return;

        var recording = inFlight.GetOrAdd(key, _ => new Lazy<Task>(() => RecordOnceAsync(key, denial)));
        try { await recording.Value; }
        finally { inFlight.TryRemove(new KeyValuePair<CacheKey, Lazy<Task>>(key, recording)); }
    }

    private async Task RecordOnceAsync(CacheKey key, AccessDenial denial)
    {
        using var timeout = new CancellationTokenSource(TimeoutLimit);
        using var capability = AccessDenialRecordingExecution.Begin();
        await using var scope = scopes.CreateAsyncScope();
        var record = scope.ServiceProvider.GetRequiredService<IUseCase<RecordAccessDenialRequest, RecordAccessDenialResponse>>();
        try
        {
            var result = await record.HandleAsync(new RecordAccessDenialRequest(denial.UserId, denial.AttemptedAction,
                denial.AttemptedActionName, denial.TraceId, denial.OccurredOn), timeout.Token);
            if (result.IsFailure) throw new InvalidOperationException("Registro de acesso negado recusado: " + result.Error.Code);
            cache.Set(key, result.Value.WindowStartedAt + RecordAccessDenialUseCase.Window, RecordAccessDenialUseCase.Window);
        }
        catch
        {
            // A falha também segura a chave pelo minuto: com o banco lento, a próxima recusa não espera outro teto de 2 s.
            // Perde-se no máximo o registro daquele minuto, que a regra já limita a um.
            cache.Set(key, clock.GetUtcNow() + RecordAccessDenialUseCase.Window, RecordAccessDenialUseCase.Window);
            throw;
        }
    }

    private sealed record CacheKey(Guid UserId, string AttemptedAction);
}
