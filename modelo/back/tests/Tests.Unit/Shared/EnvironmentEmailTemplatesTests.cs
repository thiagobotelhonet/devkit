using Shared.Messaging.Email.Templates;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Os templates versionados em <c>infra/email/templates</c> carregam como a API os carrega no startup (ADR-018): um layout
/// quebrado falha aqui, antes de impedir a API de subir num ambiente. O Devkit Produto ainda não tem categoria de e-mail, então o
/// teste renderiza o layout com a categoria fictícia de <see cref="EmailTemplateFixture"/>; quando um módulo declarar a
/// primeira categoria, ela entra aqui com os templates dela.
/// </summary>
public sealed class EnvironmentEmailTemplatesTests
{
    [Fact]
    public void Versioned_layouts_load_without_categories() =>
        Should.NotThrow(() => EmailTemplateCatalog.Load(Directory(), []));

    [Fact]
    public void Versioned_layouts_wrap_the_content_of_a_category()
    {
        var directory = EmailTemplateFixture.CreateDirectory(files =>
        {
            files["layout.html"] = File.ReadAllText(Path.Combine(Directory(), "layout.html"));
            files["layout.txt"] = File.ReadAllText(Path.Combine(Directory(), "layout.txt"));
        });
        var catalog = EmailTemplateCatalog.Load(directory, [EmailTemplateFixture.Invitation]);

        var email = catalog.Render(EmailTemplateFixture.Category, EmailTemplateFixture.Variables());

        email.Subject.ShouldBe("Convite para Empresa Exemplo");
        email.Html.ShouldContain("<title>Convite para Empresa Exemplo</title>");
        email.Html.ShouldContain("href=\"https://app.example.test/aceitar?company=a&amp;invitation=b\"");
        email.Html.ShouldContain("Devkit Produto");
        email.Text.ShouldStartWith("Empresa Empresa Exemplo");
        email.Text.ShouldContain("Devkit Produto");
    }

    private static string Directory()
    {
        for (var current = new DirectoryInfo(AppContext.BaseDirectory); current is not null; current = current.Parent)
        {
            var candidate = Path.Combine(current.FullName, "infra", "email", "templates");
            if (System.IO.Directory.Exists(candidate)) return candidate;
        }
        throw new DirectoryNotFoundException("infra/email/templates não encontrado acima da saída dos testes.");
    }
}
