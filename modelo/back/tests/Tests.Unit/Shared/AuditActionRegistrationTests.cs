using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Audit;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Declaração das ações de negócio pelo módulo dono (ADR-020): o módulo contribui na composição e quem monta a leitura
/// da trilha recolhe, sem nenhum módulo referenciar outro.
/// </summary>
public sealed class AuditActionRegistrationTests
{
    private static AuditActionDescriptor ItemCreated(string name = "Item cadastrado") =>
        new("probe.item-created", name, "Registration");

    [Fact]
    public void A_declared_action_is_resolved_with_its_name_and_category()
    {
        var services = new ServiceCollection().AddAuditActions([ItemCreated()]);

        var action = services.BuildServiceProvider().GetServices<AuditActionDescriptor>().ShouldHaveSingleItem();
        action.Code.ShouldBe("probe.item-created");
        action.Name.ShouldBe("Item cadastrado");
        action.Category.ShouldBe("Registration");
    }

    [Fact]
    public void The_same_declaration_twice_is_registered_once()
    {
        var services = new ServiceCollection().AddAuditActions([ItemCreated()]).AddAuditActions([ItemCreated()]);

        services.BuildServiceProvider().GetServices<AuditActionDescriptor>().ShouldHaveSingleItem();
    }

    [Fact]
    public void The_same_code_with_another_name_fails_the_composition()
    {
        var services = new ServiceCollection().AddAuditActions([ItemCreated()]);

        Should.Throw<InvalidOperationException>(() => services.AddAuditActions([ItemCreated("Item criado")]))
            .Message.ShouldContain("probe.item-created");
    }

    [Theory]
    [InlineData("", "Item cadastrado", "Registration")]
    [InlineData("probe.item-created", " ", "Registration")]
    [InlineData("probe.item-created", "Item cadastrado", "")]
    public void Declaration_with_an_empty_part_is_rejected(string code, string name, string category) =>
        Should.Throw<ArgumentException>(() =>
            new ServiceCollection().AddAuditActions([new AuditActionDescriptor(code, name, category)]));
}
