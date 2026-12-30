using System.Text.Encodings.Web;
using System.Text.Unicode;

namespace Shared.Messaging.Email.Templates;

/// <summary>Categoria de e-mail declarada por um módulo, com o conjunto fechado de variáveis que oferece (ADR-018).</summary>
internal sealed record EmailCategory(string Name, IReadOnlySet<string> Variables);

/// <summary>Assunto, texto e HTML prontos para enviar.</summary>
internal sealed record RenderedEmail(string Subject, string Text, string Html);

/// <summary>Templates inválidos; cada item cita arquivo, categoria ou variável, nunca o conteúdo.</summary>
internal sealed class EmailTemplateException(IReadOnlyList<string> errors) : Exception(string.Join(" ", errors))
{
    public IReadOnlyList<string> Errors { get; } = errors;
}

/// <summary>
/// Layout e templates de cada categoria, lidos de <c>Email:Templates:Path</c> uma vez, no startup (ADR-018).
/// Trocar um arquivo vale a partir da reinicialização; não há recarga a quente, para que template quebrado impeça a subida
/// em vez de derrubar envios com a API no ar.
/// </summary>
internal sealed class EmailTemplateCatalog
{
    public const string ContentVariable = "content";
    public const string SubjectVariable = "subject";
    public const string HtmlLayoutFile = "layout.html";
    public const string TextLayoutFile = "layout.txt";

    // Escapa marcação (<, >, &, aspas) e mantém acentos legíveis no código-fonte do e-mail.
    private static readonly HtmlEncoder Html = HtmlEncoder.Create(UnicodeRanges.All);

    private readonly EmailTemplate htmlLayout;
    private readonly EmailTemplate textLayout;
    private readonly IReadOnlyDictionary<string, CategoryTemplates> categories;

    private EmailTemplateCatalog(EmailTemplate htmlLayout, EmailTemplate textLayout, IReadOnlyDictionary<string, CategoryTemplates> categories)
    {
        this.htmlLayout = htmlLayout;
        this.textLayout = textLayout;
        this.categories = categories;
    }

    /// <exception cref="EmailTemplateException">Diretório, arquivo, marcador ou variável inválidos.</exception>
    public static EmailTemplateCatalog Load(string directory, IEnumerable<EmailCategory> declared)
    {
        var errors = new List<string>();
        if (string.IsNullOrWhiteSpace(directory) || !Directory.Exists(directory))
            throw new EmailTemplateException(["Configure Email:Templates:Path com um diretório existente."]);

        var layoutVariables = new HashSet<string>(StringComparer.Ordinal) { ContentVariable, SubjectVariable };
        var htmlLayout = ReadLayout(directory, HtmlLayoutFile, layoutVariables, errors);
        var textLayout = ReadLayout(directory, TextLayoutFile, layoutVariables, errors);

        var categories = new Dictionary<string, CategoryTemplates>(StringComparer.Ordinal);
        foreach (var category in declared)
        {
            if (categories.ContainsKey(category.Name)) continue;
            var subject = Read(directory, category, ".subject.txt", errors);
            var text = Read(directory, category, ".txt", errors);
            var html = Read(directory, category, ".html", errors);
            if (subject is not null && text is not null && html is not null)
                categories[category.Name] = new CategoryTemplates(category, subject, text, html);
        }
        if (errors.Count > 0) throw new EmailTemplateException(errors);
        return new EmailTemplateCatalog(htmlLayout!, textLayout!, categories);
    }

    /// <exception cref="ArgumentException">Categoria sem template ou variável usada sem valor; a mensagem não traz valores.</exception>
    public RenderedEmail Render(string category, IReadOnlyDictionary<string, string> variables)
    {
        if (!categories.TryGetValue(category, out var templates))
            throw new ArgumentException($"Categoria de e-mail sem template registrado: {category}.", nameof(category));
        string ValueOf(string name) =>
            variables.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value)
                ? value
                : throw new ArgumentException($"Variável sem valor no e-mail {category}: {name}.", nameof(variables));

        // Quebra de linha no assunto viraria cabeçalho quebrado; um valor digitado pode trazê-la.
        var subject = templates.Subject.Render(ValueOf).Replace("\r", " ", StringComparison.Ordinal)
            .Replace("\n", " ", StringComparison.Ordinal).Trim();
        var text = textLayout.Render(name => name == ContentVariable ? templates.Text.Render(ValueOf) : subject);
        var contentHtml = templates.Html.Render(name => Html.Encode(ValueOf(name)));
        var html = htmlLayout.Render(name => name == ContentVariable ? contentHtml : Html.Encode(subject));
        return new RenderedEmail(subject, text, html);
    }

    public bool Contains(string category) => categories.ContainsKey(category);

    private static EmailTemplate? ReadLayout(string directory, string file, HashSet<string> allowed, List<string> errors)
    {
        var path = System.IO.Path.Combine(directory, file);
        if (!File.Exists(path))
        {
            errors.Add($"Template ausente: {file}.");
            return null;
        }
        var template = EmailTemplate.Parse(File.ReadAllText(path), file, errors);
        foreach (var unknown in template.Variables.Where(v => !allowed.Contains(v)).Order(StringComparer.Ordinal))
            errors.Add($"Variável desconhecida em {file}: {unknown}.");
        if (template.Occurrences(ContentVariable) != 1)
            errors.Add($"{file} precisa de {{{{{ContentVariable}}}}} exatamente uma vez.");
        return template;
    }

    private static EmailTemplate? Read(string directory, EmailCategory category, string suffix, List<string> errors)
    {
        var file = category.Name + suffix;
        var path = System.IO.Path.Combine(directory, file);
        if (!File.Exists(path))
        {
            errors.Add($"Template ausente para a categoria {category.Name}: {file}.");
            return null;
        }
        var template = EmailTemplate.Parse(File.ReadAllText(path), file, errors);
        foreach (var variable in template.Variables.Order(StringComparer.Ordinal))
        {
            if (variable is ContentVariable or SubjectVariable)
                errors.Add($"Variável reservada ao layout em {file}: {variable}.");
            else if (!category.Variables.Contains(variable))
                errors.Add($"Variável desconhecida em {file}: {variable}.");
        }
        return template;
    }

    private sealed record CategoryTemplates(EmailCategory Category, EmailTemplate Subject, EmailTemplate Text, EmailTemplate Html);
}
