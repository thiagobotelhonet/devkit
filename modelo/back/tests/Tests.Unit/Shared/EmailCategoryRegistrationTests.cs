using Microsoft.Extensions.DependencyInjection;
using Shared.Messaging.Email;
using Shared.Messaging.Email.Templates;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>Declaração de categoria e variáveis pelo módulo (ADR-018).</summary>
public sealed class EmailCategoryRegistrationTests
{
    [Fact]
    public void Category_is_registered_with_its_variables()
    {
        var services = new ServiceCollection().AddEmailCategory("probe.invitation", "companyName", "acceptUrl");

        var category = services.BuildServiceProvider().GetServices<EmailCategory>().ShouldHaveSingleItem();
        category.Name.ShouldBe("probe.invitation");
        category.Variables.ShouldBe(["companyName", "acceptUrl"], ignoreOrder: true);
    }

    [Fact]
    public void Same_declaration_twice_is_registered_once()
    {
        var services = new ServiceCollection()
            .AddEmailCategory("probe.invitation", "companyName")
            .AddEmailCategory("probe.invitation", "companyName");

        services.BuildServiceProvider().GetServices<EmailCategory>().ShouldHaveSingleItem();
    }

    [Fact]
    public void Same_category_with_other_variables_fails_the_composition()
    {
        var services = new ServiceCollection().AddEmailCategory("probe.invitation", "companyName");

        Should.Throw<InvalidOperationException>(() => services.AddEmailCategory("probe.invitation", "acceptUrl"))
            .Message.ShouldContain("probe.invitation");
    }

    [Theory]
    [InlineData("")]
    [InlineData("Identity.Invitation")]
    [InlineData("identity invitation")]
    public void Category_out_of_format_is_rejected(string category)
    {
        Should.Throw<ArgumentException>(() => new ServiceCollection().AddEmailCategory(category, "companyName"));
    }

    [Theory]
    [InlineData("1nome")]
    [InlineData("nome-do-cliente")]
    [InlineData("content")]
    [InlineData("subject")]
    public void Variable_out_of_format_or_reserved_is_rejected(string variable)
    {
        Should.Throw<ArgumentException>(() => new ServiceCollection().AddEmailCategory("probe.invitation", variable));
    }

    [Fact]
    public void Category_too_long_is_rejected()
    {
        Should.Throw<ArgumentException>(() => new ServiceCollection().AddEmailCategory(new string('c', 65), "nome"));
    }
}
