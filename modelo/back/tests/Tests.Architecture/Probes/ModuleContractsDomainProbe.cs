using Shared.Contracts.Audit;

namespace Tests.Architecture.Probes.ModuleContracts.Domain;

/// <summary>
/// Domain de sonda que usa um tipo do <c>Shared.Contracts.Modules</c>. O namespace (<c>Shared.Contracts.Audit</c>) passa
/// na regra de prefixo do Domain; a regra por assembly precisa reprovar este tipo.
/// </summary>
internal static class ModuleContractsDomainProbe
{
    public static bool IsSecurity(AuditActionCategory category) => category == AuditActionCategory.Security;
}

/// <summary>
/// Vizinho que só cita a categoria por <c>nameof</c>, como o <c>&lt;Name&gt;AuditActions</c> de cada módulo: o compilador
/// grava o texto, sem referência ao tipo, e este não pode aparecer entre os tipos em violação.
/// </summary>
internal static class NameofOnlyDomainProbe
{
    public static string Category => nameof(AuditActionCategory.Users);
}
