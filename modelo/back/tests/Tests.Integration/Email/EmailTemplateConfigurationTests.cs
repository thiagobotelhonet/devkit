using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Shared.Messaging.Email.Templates;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Email;

/// <summary>
/// Templates vêm da configuração do ambiente (ADR-018): trocar o diretório muda o e-mail sem nova
/// versão do código, e template com variável desconhecida impede a API de subir.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class EmailTemplateConfigurationTests(ApiFactory factory)
{
    private static readonly Dictionary<string, string> Variables = new()
    {
        ["companyName"] = "Empresa Exemplo",
        ["acceptUrl"] = "https://app.example.test/convites/aceitar?company=a&invitation=b",
        ["expiresAt"] = "20/10/2026 às 11:03",
    };

    [Fact]
    public async Task Another_template_directory_changes_the_email_without_a_new_build()
    {
        await using var alternate = new AlternateEmailTemplatesFactory();
        await alternate.StartDatabaseAsync();

        var neutral = Render(factory.Services);
        var changed = Render(alternate.Services);

        neutral.Subject.ShouldBe("Convite para acessar Empresa Exemplo");
        changed.Subject.ShouldBe("Outro assunto para Empresa Exemplo");
        changed.Html.ShouldContain("<p>Modelo alternativo</p>");
    }

    [Fact]
    public async Task Unknown_variable_stops_the_api_from_starting_and_names_the_file_and_the_variable()
    {
        await using var broken = new BrokenEmailTemplatesFactory();
        await broken.StartDatabaseAsync();

        var error = Should.Throw<Exception>(() => broken.Services);

        var validation = Unwrap(error).ShouldNotBeNull();
        validation.Failures.ShouldContain("Variável desconhecida em probe.invitation.html: nomeDoCliente.");
        validation.Message.ShouldNotContain(BrokenEmailTemplatesFactory.SecretText);
    }

    private static RenderedEmail Render(IServiceProvider services) =>
        services.GetRequiredService<EmailTemplateCatalog>().Render("probe.invitation", Variables);

    private static OptionsValidationException? Unwrap(Exception? error)
    {
        for (var current = error; current is not null; current = current.InnerException)
        {
            if (current is OptionsValidationException validation) return validation;
            if (current is AggregateException aggregate)
                return aggregate.InnerExceptions.Select(Unwrap).FirstOrDefault(found => found is not null);
        }
        return null;
    }
}

/// <summary>Factory com um diretório de templates diferente do neutro, como outro ambiente.</summary>
public sealed class AlternateEmailTemplatesFactory : ApiFactory
{
    private static readonly string Directory = CopyNeutral(files =>
    {
        files["probe.invitation.subject.txt"] = "Outro assunto para {{companyName}}";
        files["probe.invitation.html"] = "<p>Modelo alternativo</p><a href=\"{{acceptUrl}}\">{{companyName}}</a>";
    });

    protected override string EmailTemplatesPath => Directory;

    internal static string CopyNeutral(Action<Dictionary<string, string>> change)
    {
        var files = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var path in System.IO.Directory.GetFiles(NeutralEmailTemplatesPath)) files[Path.GetFileName(path)] = File.ReadAllText(path);
        change(files);
        var directory = Path.Combine(Path.GetTempPath(), "email-templates-" + Guid.NewGuid().ToString("N"));
        System.IO.Directory.CreateDirectory(directory);
        foreach (var (name, content) in files) File.WriteAllText(Path.Combine(directory, name), content);
        return directory;
    }
}

/// <summary>Factory cujo template usa uma variável que a categoria não oferece.</summary>
public sealed class BrokenEmailTemplatesFactory : ApiFactory
{
    public const string SecretText = "texto-do-template-que-nao-pode-vazar";

    private static readonly string Directory = AlternateEmailTemplatesFactory.CopyNeutral(files =>
        files["probe.invitation.html"] = $"<p>{SecretText} {{{{nomeDoCliente}}}}</p>");

    protected override string EmailTemplatesPath => Directory;
}
