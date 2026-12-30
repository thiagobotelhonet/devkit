using Shared.Contracts.Audit;

namespace Module.ModuleName.Domain;

/// <summary>
/// Ações de negócio do módulo na trilha de auditoria (DB-API-20, EXT-07). Cada <c>[Command]</c> declara a sua com
/// <see cref="IAuditActionScope.Declare"/> antes de gravar, e o <c>Module.Audit</c> resolve nome e categoria na leitura.
/// </summary>
/// <remarks>
/// O valor de cada constante é contrato, no formato <c>module-route.fato</c>: a trilha o guarda, e o filtro por ação e
/// por categoria o compara. Renomear a constante é livre; mudar o valor tira do resultado tudo o que foi gravado antes.
/// </remarks>
public static class ModuleNameAuditActions
{
    /// <summary>As ações deste módulo, com o nome que a pessoa lê e a categoria.</summary>
    public static IReadOnlyList<AuditActionDescriptor> All { get; } =
    [
    ];
}
