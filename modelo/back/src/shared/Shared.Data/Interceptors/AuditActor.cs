using Shared.Contracts.Audit;

namespace Shared.Data.Interceptors;

/// <summary>Quem a trilha grava como autor de uma gravação.</summary>
public static class AuditActor
{
    /// <summary>
    /// Nenhuma conta quando a ação é do sistema (<see cref="AuditAction.AuthoredBySystem"/>); senão, a conta declarada na
    /// ação, quando a gravação executa fora da requisição o que essa conta pediu (o consumidor de evento); senão, a conta
    /// da requisição. Sem conta, o registro sai com o usuário <c>system</c>.
    /// </summary>
    public static Guid? Resolve(AuditAction? action, Guid? currentUserId) =>
        action is { AuthoredBySystem: true } ? null : action?.ActorId ?? currentUserId;
}
