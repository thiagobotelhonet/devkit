using Shared.Contracts.Audit;

namespace Module.Identity.Domain;

/// <summary>
/// Ações de negócio do <c>Module.Identity</c> na trilha de auditoria (ADR-020). O caso de uso declara a ação com
/// <see cref="IAuditActionScope.Declare"/> antes de salvar, e o <c>Module.Audit</c> resolve nome e categoria na leitura.
/// </summary>
/// <remarks>
/// <para>
/// O valor de cada constante é contrato: a trilha o guarda, e o filtro por ação e por categoria o compara. Renomear a
/// constante é livre; mudar o valor tira do resultado tudo o que foi gravado antes.
/// </para>
/// <para>
/// Nenhuma ação daqui tem detalhe: o alvo de todas é uma conta, e o detalhe não pode levar dado de pessoa. O registro
/// já aponta a conta pela chave da entidade.
/// </para>
/// </remarks>
public static class IdentityAuditActions
{
    /// <summary>Vínculo local criado para uma conta que já existe no provedor OIDC, por um administrador.</summary>
    public const string UserRegistered = "identity.user-registered";

    /// <summary>Primeira conta administrativa vinculada pelo comando <c>bootstrap-identity</c>, fora de requisição.</summary>
    public const string FirstAdministratorLinked = "identity.first-administrator-linked";

    /// <summary>Conta desativada: deixa de entrar, e as sessões abertas são encerradas.</summary>
    public const string UserDeactivated = "identity.user-deactivated";

    /// <summary>Conta inativa reativada.</summary>
    public const string UserReactivated = "identity.user-reactivated";

    /// <summary>Sessões de uma conta ativa encerradas: os tokens emitidos antes deixam de valer.</summary>
    public const string UserSessionsRevoked = "identity.user-sessions-revoked";

    /// <summary>As ações deste módulo com o nome que a pessoa lê e a categoria.</summary>
    public static IReadOnlyList<AuditActionDescriptor> All { get; } =
    [
        new(UserRegistered, "Usuário vinculado", nameof(AuditActionCategory.Users)),
        new(FirstAdministratorLinked, "Primeiro administrador vinculado", nameof(AuditActionCategory.Users)),
        new(UserDeactivated, "Usuário desativado", nameof(AuditActionCategory.Users)),
        new(UserReactivated, "Usuário reativado", nameof(AuditActionCategory.Users)),
        new(UserSessionsRevoked, "Sessões do usuário encerradas", nameof(AuditActionCategory.Users)),
    ];
}
