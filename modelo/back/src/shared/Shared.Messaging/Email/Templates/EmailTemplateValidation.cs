using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Shared.Messaging.Email.Templates;

/// <summary>
/// Carrega os templates no startup com as categorias registradas pelos módulos: arquivo ausente,
/// marcador inválido ou variável desconhecida impedem a subida, com mensagem que cita arquivo e variável, nunca o texto.
/// </summary>
internal sealed class EmailTemplateValidation(IEnumerable<EmailCategory> categories, IHostEnvironment environment)
    : IValidateOptions<EmailOptions>
{
    public ValidateOptionsResult Validate(string? name, EmailOptions options)
    {
        try
        {
            EmailTemplateCatalog.Load(ResolvePath(options, environment), categories);
            return ValidateOptionsResult.Success;
        }
        catch (EmailTemplateException exception)
        {
            return ValidateOptionsResult.Fail(exception.Errors);
        }
    }

    /// <summary>Caminho relativo parte da raiz de conteúdo do host, como os demais arquivos de configuração.</summary>
    public static string ResolvePath(EmailOptions options, IHostEnvironment environment) =>
        string.IsNullOrWhiteSpace(options.Templates.Path)
            ? ""
            : Path.GetFullPath(options.Templates.Path, environment.ContentRootPath);
}
