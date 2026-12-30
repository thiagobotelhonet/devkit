using Shared.Contracts.Audit;

namespace Module.Audit.Domain;

/// <summary>O nome em pt-BR de cada categoria de ação, como a leitura da trilha a mostra (ADR-020).</summary>
/// <remarks>
/// <para>
/// <b>Por que o nome da categoria mora aqui, e o da ação não.</b> A ação é descrita pelo módulo dono da entidade, que
/// é quem sabe o que ela significa no negócio dele. A categoria é agrupamento da própria leitura da trilha; nomeá-la
/// aqui não faz este módulo conhecer nenhum outro.
/// </para>
/// <para>
/// A exaustividade é provada por <c>Tests.Unit/Audit/AuditActionCatalogTests</c>: categoria nova sem nome reprova, e
/// nome sem categoria também.
/// </para>
/// </remarks>
public static class AuditActionCategoryNames
{
    private static readonly Dictionary<AuditActionCategory, string> NamesByCategory = new()
    {
        [AuditActionCategory.Users] = "Usuários",
        [AuditActionCategory.Security] = "Segurança",
    };

    /// <summary>As categorias que têm nome declarado, para o teste de exaustividade cruzar com o enum.</summary>
    public static IReadOnlyCollection<AuditActionCategory> Categories => NamesByCategory.Keys;

    /// <summary>Nome da categoria em pt-BR, ou nulo quando o registro não tem ação e portanto não tem categoria.</summary>
    public static string? Of(AuditActionCategory? category) =>
        category is { } value && NamesByCategory.TryGetValue(value, out var name) ? name : null;
}
