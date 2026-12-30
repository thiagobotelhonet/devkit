using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Shared.Messaging.Email;
using Shared.Messaging.Email.Templates;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Templates validados no startup (ADR-018): cada falha cita categoria, arquivo e
/// variável, nunca o texto do template.
/// </summary>
public sealed class EmailTemplateValidationTests
{
    private const string SecretText = "texto-confidencial-do-template";

    [Fact]
    public void Valid_directory_loads()
    {
        Should.NotThrow(() => EmailTemplateFixture.Catalog());
    }

    [Fact]
    public void Missing_directory_is_rejected()
    {
        Errors(() => EmailTemplateCatalog.Load(Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N")), [EmailTemplateFixture.Invitation]))
            .ShouldBe(["Configure Email:Templates:Path com um diretório existente."]);
    }

    [Theory]
    [InlineData("probe.invitation.html")]
    [InlineData("probe.invitation.txt")]
    [InlineData("probe.invitation.subject.txt")]
    public void Missing_category_file_is_rejected(string file)
    {
        Errors(() => EmailTemplateFixture.Catalog(files => files[file] = null))
            .ShouldBe([$"Template ausente para a categoria probe.invitation: {file}."]);
    }

    [Theory]
    [InlineData("layout.html")]
    [InlineData("layout.txt")]
    public void Missing_layout_is_rejected(string file)
    {
        Errors(() => EmailTemplateFixture.Catalog(files => files[file] = null)).ShouldBe([$"Template ausente: {file}."]);
    }

    [Fact]
    public void Unknown_variable_is_rejected_with_file_and_name_and_without_the_text()
    {
        var errors = Errors(() => EmailTemplateFixture.Catalog(files =>
            files["probe.invitation.html"] = $"<p>{SecretText} {{{{nomeDoCliente}}}}</p>"));

        errors.ShouldBe(["Variável desconhecida em probe.invitation.html: nomeDoCliente."]);
        errors.ShouldAllBe(error => !error.Contains(SecretText));
    }

    [Theory]
    [InlineData("<p>{{ }}</p>")]
    [InlineData("<p>{{1nome}}</p>")]
    [InlineData("<p>{{nome-do-cliente}}</p>")]
    [InlineData("<p>sem fechamento {{companyName</p>")]
    public void Malformed_placeholder_is_rejected_with_the_line(string html)
    {
        Errors(() => EmailTemplateFixture.Catalog(files => files["probe.invitation.html"] = "<div>\n" + html))
            .ShouldBe(["Marcador inválido em probe.invitation.html, linha 2."]);
    }

    [Theory]
    [InlineData("<body>sem conteúdo</body>")]
    [InlineData("<body>{{content}}{{content}}</body>")]
    public void Layout_needs_content_exactly_once(string layout)
    {
        Errors(() => EmailTemplateFixture.Catalog(files => files["layout.html"] = layout))
            .ShouldBe(["layout.html precisa de {{content}} exatamente uma vez."]);
    }

    [Fact]
    public void Layout_accepts_only_content_and_subject()
    {
        Errors(() => EmailTemplateFixture.Catalog(files => files["layout.txt"] = "{{content}} {{companyName}}"))
            .ShouldBe(["Variável desconhecida em layout.txt: companyName."]);
    }

    [Theory]
    [InlineData("content")]
    [InlineData("subject")]
    public void Category_template_cannot_use_layout_variables(string variable)
    {
        Errors(() => EmailTemplateFixture.Catalog(files => files["probe.invitation.txt"] = "{{" + variable + "}}"))
            .ShouldBe([$"Variável reservada ao layout em probe.invitation.txt: {variable}."]);
    }

    [Fact]
    public void Category_may_skip_offered_variables()
    {
        Should.NotThrow(() => EmailTemplateFixture.Catalog(files => files["probe.invitation.subject.txt"] = "Convite"));
    }

    [Fact]
    public void All_failures_are_reported_together()
    {
        Errors(() => EmailTemplateFixture.Catalog(files =>
        {
            files["layout.txt"] = null;
            files["probe.invitation.html"] = "{{nomeDoCliente}}";
        })).Count.ShouldBe(2);
    }

    [Fact]
    public void Startup_validation_resolves_a_relative_path_from_the_content_root_and_fails_with_the_messages()
    {
        var directory = EmailTemplateFixture.CreateDirectory(files => files["probe.invitation.html"] = "{{nomeDoCliente}}");
        var environment = new Environment(Path.GetDirectoryName(directory)!);
        var validation = new EmailTemplateValidation([EmailTemplateFixture.Invitation], environment);

        var result = validation.Validate(null, new EmailOptions { Templates = { Path = Path.GetFileName(directory) } });

        result.Failed.ShouldBeTrue();
        result.Failures.ShouldBe(["Variável desconhecida em probe.invitation.html: nomeDoCliente."]);
        validation.Validate(null, new EmailOptions()).Failures.ShouldBe(["Configure Email:Templates:Path com um diretório existente."]);
    }

    private static List<string> Errors(Func<object> load) => Should.Throw<EmailTemplateException>(load).Errors.ToList();

    private sealed class Environment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
