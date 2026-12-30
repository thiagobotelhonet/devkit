using Shared.Messaging.Email.Templates;

namespace Tests.Unit.Shared;

/// <summary>Diretório temporário de templates para os testes do envio (ADR-018). A categoria é fictícia, só destes testes.</summary>
internal static class EmailTemplateFixture
{
    public const string Category = "probe.invitation";

    public static readonly EmailCategory Invitation =
        new(Category, new HashSet<string>(["companyName", "acceptUrl", "expiresAt"], StringComparer.Ordinal));

    public static Dictionary<string, string> DefaultFiles() => new()
    {
        ["layout.html"] = "<html><head><title>{{subject}}</title></head><body>{{content}}<footer>Rodapé</footer></body></html>",
        ["layout.txt"] = "{{content}}\n--\nRodapé",
        ["probe.invitation.subject.txt"] = "Convite para {{ companyName }}\n",
        ["probe.invitation.txt"] = "Empresa {{companyName}}\nLink: {{acceptUrl}}\nVale até {{expiresAt}}",
        ["probe.invitation.html"] = "<p>Empresa {{companyName}}</p><a href=\"{{acceptUrl}}\">Aceitar convite</a><p>Vale até {{expiresAt}}</p>",
    };

    /// <summary>Cria o diretório com os arquivos padrão; <paramref name="change"/> altera ou remove (valor nulo) arquivos.</summary>
    public static string CreateDirectory(Action<Dictionary<string, string?>>? change = null)
    {
        var files = DefaultFiles().ToDictionary(pair => pair.Key, pair => (string?)pair.Value);
        change?.Invoke(files);
        var directory = Path.Combine(Path.GetTempPath(), "email-templates-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        foreach (var (name, content) in files)
            if (content is not null) File.WriteAllText(Path.Combine(directory, name), content);
        return directory;
    }

    public static EmailTemplateCatalog Catalog(Action<Dictionary<string, string?>>? change = null) =>
        EmailTemplateCatalog.Load(CreateDirectory(change), [Invitation]);

    /// <summary>
    /// Catálogo com o convite e outras categorias com os mesmos templates: testes que medem a telemetria usam categoria
    /// própria, porque os contadores são globais e outros testes enviam em paralelo.
    /// </summary>
    public static EmailTemplateCatalog CatalogWith(params string[] categories)
    {
        var directory = CreateDirectory(files =>
        {
            foreach (var category in categories)
                foreach (var suffix in new[] { ".subject.txt", ".txt", ".html" })
                    files[category + suffix] = files[Category + suffix];
        });
        return EmailTemplateCatalog.Load(directory,
            [Invitation, .. categories.Select(name => new EmailCategory(name, Invitation.Variables))]);
    }

    public static Dictionary<string, string> Variables() => new()
    {
        ["companyName"] = "Empresa Exemplo",
        ["acceptUrl"] = "https://app.example.test/aceitar?company=a&invitation=b",
        ["expiresAt"] = "20/10/2026 às 11:03",
    };
}
