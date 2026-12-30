using Module.Audit.Domain;
using Shared.Contracts.Audit;
using Shouldly;

namespace Tests.Unit.Audit;

/// <summary>O nome em pt-BR de cada categoria de ação (ADR-020).</summary>
/// <remarks>
/// A igualdade vale nos dois sentidos, como no catálogo de ações: categoria nova sem nome reprova, e nome de categoria
/// que não existe mais também.
/// </remarks>
public sealed class AuditActionCategoryNamesTests
{
    [Fact]
    public void Every_category_has_a_name_and_there_is_no_name_without_category()
    {
        var categories = Enum.GetValues<AuditActionCategory>().Order().ToList();

        AuditActionCategoryNames.Categories.Order().ToList().ShouldBe(categories,
            "As categorias com nome divergiram do enum. Categoria nova entra em AuditActionCategoryNames; nome de "
            + "categoria que deixou de existir sai.");
    }

    [Fact]
    public void Every_name_is_filled()
    {
        var withoutName = Enum.GetValues<AuditActionCategory>()
            .Where(category => string.IsNullOrWhiteSpace(AuditActionCategoryNames.Of(category)))
            .ToList();

        withoutName.ShouldBeEmpty("Categoria de ação sem nome em pt-BR");
    }

    [Fact]
    public void Record_without_action_has_no_category_name() =>
        AuditActionCategoryNames.Of(null).ShouldBeNull("Registro sem ação não tem categoria");
}
