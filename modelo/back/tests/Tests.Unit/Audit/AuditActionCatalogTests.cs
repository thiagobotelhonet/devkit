using Module.Audit.Domain;
using Module.Identity.Domain;
using Shared.Contracts.Audit;
using Shouldly;

namespace Tests.Unit.Audit;

/// <summary>
/// O catálogo de ações de negócio da trilha (ADR-020). Código, nome em pt-BR e categoria são declarados pelo módulo
/// dono da ação e recolhidos na subida; o catálogo não escolhe nada.
/// </summary>
/// <remarks>
/// A igualdade entre as constantes dos módulos e o catálogo vale nos dois sentidos: ação nova sem nome e sem categoria
/// reprova, e descritor que não corresponde a nenhuma constante também. O catálogo aqui é montado pelo próprio teste
/// (<see cref="DeclaredAuditActions.Catalog"/>); que a <b>composição</b> da aplicação recolha o que cada módulo declarou
/// é provado por <c>Tests.Integration/Audit/AuditActionTests</c>.
/// </remarks>
public sealed class AuditActionCatalogTests
{
    private static readonly AuditActionCatalog Catalog = DeclaredAuditActions.Catalog;

    [Fact]
    public void Every_action_declared_by_a_module_is_in_the_catalog_and_the_catalog_has_no_other()
    {
        var declared = DeclaredAuditActions.Codes.Order(StringComparer.Ordinal).ToList();

        Catalog.Codes.Order(StringComparer.Ordinal).ToList().ShouldBe(declared,
            "As ações declaradas pelos módulos divergiram do catálogo. Constante nova entra no 'All' do próprio módulo, "
            + "com o nome em pt-BR e a categoria; descritor que não corresponde a nenhuma constante sai.");
    }

    [Fact]
    public void Every_action_in_the_catalog_has_a_name_and_a_category()
    {
        var withoutDescription = Catalog.Codes
            .Where(code => string.IsNullOrWhiteSpace(Catalog.NameOf(code)) || Catalog.CategoryOf(code) is null)
            .ToList();

        withoutDescription.ShouldBeEmpty("Ação de negócio sem nome em pt-BR ou sem categoria");
    }

    /// <summary>Dois códigos com o mesmo nome deixariam quem lê a trilha sem distinguir o que aconteceu.</summary>
    [Fact]
    public void No_two_actions_share_the_same_name()
    {
        var repeated = Catalog.Codes
            .GroupBy(code => Catalog.NameOf(code), StringComparer.Ordinal)
            .Where(group => group.Count() > 1)
            .Select(group => group.Key)
            .ToList();

        repeated.ShouldBeEmpty("Nome de ação repetido em mais de um código de ação");
    }

    [Fact]
    public void Name_and_category_of_an_unknown_or_absent_action_are_nothing()
    {
        Catalog.CategoryOf(null).ShouldBeNull();
        Catalog.NameOf(null).ShouldBeNull();
        Catalog.CategoryOf("probe.unknown-action").ShouldBeNull();
        Catalog.NameOf("probe.unknown-action").ShouldBeNull();
    }

    [Fact]
    public void Codes_of_a_category_are_the_actions_declared_with_it() =>
        Catalog.CodesOf(AuditActionCategory.Security).ShouldBe([AccessDenialAuditActions.AccessDenied]);

    [Theory]
    [InlineData(IdentityAuditActions.UserRegistered, "Usuário vinculado", AuditActionCategory.Users)]
    [InlineData(IdentityAuditActions.UserDeactivated, "Usuário desativado", AuditActionCategory.Users)]
    [InlineData(AccessDenialAuditActions.AccessDenied, "Acesso negado", AuditActionCategory.Security)]
    public void An_action_of_each_module_has_its_name_and_category(string code, string name, AuditActionCategory category)
    {
        Catalog.NameOf(code).ShouldBe(name);
        Catalog.CategoryOf(code).ShouldBe(category);
    }

    /// <summary>Declaração mal formada derruba a montagem do catálogo, em vez de aparecer sem nome ou sem agrupamento.</summary>
    [Fact]
    public void A_category_outside_the_declared_set_fails_the_composition() =>
        Should.Throw<InvalidOperationException>(() =>
                new AuditActionCatalog([new AuditActionDescriptor("probe.item-created", "Item cadastrado", "Cadastro")]))
            .Message.ShouldContain("Cadastro");

    /// <summary>Número fora do enum também é recusado: <c>Enum.TryParse</c> sozinho aceitaria "99".</summary>
    [Fact]
    public void A_numeric_category_outside_the_enum_fails_the_composition() =>
        Should.Throw<InvalidOperationException>(() =>
            new AuditActionCatalog([new AuditActionDescriptor("probe.item-created", "Item cadastrado", "99")]));

    [Fact]
    public void The_same_code_declared_twice_fails_the_composition() =>
        Should.Throw<InvalidOperationException>(() => new AuditActionCatalog(
            [
                new AuditActionDescriptor("probe.item-created", "Item cadastrado", nameof(AuditActionCategory.Users)),
                new AuditActionDescriptor("probe.item-created", "Item criado", nameof(AuditActionCategory.Users)),
            ]))
            .Message.ShouldContain("probe.item-created");
}
