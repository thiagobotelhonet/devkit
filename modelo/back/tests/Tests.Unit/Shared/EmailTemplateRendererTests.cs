using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>Montagem do e-mail pelo template (ADR-018).</summary>
public sealed class EmailTemplateRendererTests
{
    [Fact]
    public void Subject_text_and_html_come_from_the_category_inside_the_layout()
    {
        var email = EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, EmailTemplateFixture.Variables());

        email.Subject.ShouldBe("Convite para Empresa Exemplo");
        email.Text.ShouldBe("Empresa Empresa Exemplo\nLink: https://app.example.test/aceitar?company=a&invitation=b\nVale até 20/10/2026 às 11:03\n--\nRodapé");
        email.Html.ShouldStartWith("<html><head><title>Convite para Empresa Exemplo</title></head><body><p>Empresa Empresa Exemplo</p>");
        email.Html.ShouldContain("<a href=\"https://app.example.test/aceitar?company=a&amp;invitation=b\">Aceitar convite</a>");
        email.Html.ShouldEndWith("<footer>Rodapé</footer></body></html>");
    }

    [Fact]
    public void Values_are_escaped_in_the_html_and_literal_in_the_text()
    {
        var variables = EmailTemplateFixture.Variables();
        variables["companyName"] = "A & B <script>alert(1)</script> \"Ltda\"";

        var email = EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, variables);

        email.Html.ShouldNotContain("<script>");
        email.Html.ShouldContain("A &amp; B &lt;script&gt;alert(1)&lt;/script&gt; &quot;Ltda&quot;");
        email.Text.ShouldContain("A & B <script>alert(1)</script> \"Ltda\"");
        email.Html.ShouldContain("<title>Convite para A &amp; B &lt;script&gt;");
    }

    [Fact]
    public void Accents_stay_readable_in_the_html()
    {
        var variables = EmailTemplateFixture.Variables();
        variables["companyName"] = "Indústria Açúcar";

        EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, variables).Html.ShouldContain("Indústria Açúcar");
    }

    [Fact]
    public void Placeholder_inside_a_value_is_not_read_again()
    {
        var variables = EmailTemplateFixture.Variables();
        variables["companyName"] = "Empresa {{acceptUrl}}";

        var email = EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, variables);

        email.Text.ShouldContain("Empresa Empresa {{acceptUrl}}");
        email.Html.ShouldContain("Empresa Empresa {{acceptUrl}}");
    }

    [Fact]
    public void Line_breaks_in_the_subject_become_spaces()
    {
        var variables = EmailTemplateFixture.Variables();
        variables["companyName"] = "Empresa\r\nBcc: alguem@example.test";

        EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, variables).Subject
            .ShouldBe("Convite para Empresa  Bcc: alguem@example.test");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void Used_variable_without_value_is_a_violated_contract_without_values_in_the_message(string? value)
    {
        var variables = EmailTemplateFixture.Variables();
        if (value is null) variables.Remove("expiresAt");
        else variables["expiresAt"] = value;

        var error = Should.Throw<ArgumentException>(() => EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, variables));

        error.Message.ShouldContain("probe.invitation");
        error.Message.ShouldContain("expiresAt");
        error.Message.ShouldNotContain("Empresa Exemplo");
    }

    [Fact]
    public void Extra_variable_is_ignored()
    {
        var variables = EmailTemplateFixture.Variables();
        variables["outra"] = "valor";

        Should.NotThrow(() => EmailTemplateFixture.Catalog().Render(EmailTemplateFixture.Category, variables));
    }

    [Fact]
    public void Category_without_template_is_a_violated_contract()
    {
        var error = Should.Throw<ArgumentException>(() =>
            EmailTemplateFixture.Catalog().Render("tests.sem-template", EmailTemplateFixture.Variables()));

        error.Message.ShouldContain("tests.sem-template");
    }
}
