using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Shared.Messaging.Email.Templates;

namespace Shared.Messaging.Email;

public static class EmailServiceCollectionExtensions
{
    /// <summary>
    /// Registra <see cref="IEmailSender"/>, os templates e a configuração <c>Email</c>, validados no startup (ADR-018).
    /// Chamado uma vez pelo host, só na API em execução: os comandos de operação não enviam e-mail nem
    /// precisam do servidor.
    /// </summary>
    public static IHostApplicationBuilder AddSharedEmail(this IHostApplicationBuilder builder)
    {
        builder.Services.AddOptions<EmailOptions>().BindConfiguration(EmailOptions.Section).ValidateOnStart();
        builder.Services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<EmailOptions>, EmailOptionsValidation>());
        builder.Services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<EmailOptions>, EmailTemplateValidation>());
        builder.Services.TryAddSingleton(provider => EmailTemplateCatalog.Load(
            EmailTemplateValidation.ResolvePath(provider.GetRequiredService<IOptions<EmailOptions>>().Value,
                provider.GetRequiredService<IHostEnvironment>()),
            provider.GetServices<EmailCategory>()));
        // Sem módulo de registro de envios, o envio segue sem gravar; com ele, a implementação do módulo prevalece.
        builder.Services.TryAddSingleton<IEmailDeliveryLog, NullEmailDeliveryLog>();
        builder.Services.TryAddSingleton<IEmailSender, SmtpEmailSender>();
        return builder;
    }

    /// <summary>
    /// Declara uma categoria de e-mail e o conjunto fechado de variáveis que o módulo oferece aos templates dela
    /// (ADR-018). Os templates <c>&lt;categoria&gt;.subject.txt</c>, <c>.txt</c> e <c>.html</c> passam a ser
    /// obrigatórios no diretório de templates. Chame no <c>ConfigureServices</c> do módulo dono, só na API em execução.
    /// </summary>
    /// <exception cref="ArgumentException">Categoria ou variável fora do formato, ou nome reservado ao layout.</exception>
    /// <exception cref="InvalidOperationException">A mesma categoria já foi declarada com outras variáveis.</exception>
    public static IServiceCollection AddEmailCategory(this IServiceCollection services, string category, params string[] variables)
    {
        if (!EmailMessage.IsValidCategory(category))
            throw new ArgumentException("Categoria do e-mail fora do formato: minúsculas, dígitos, ponto e hífen, até 64 caracteres.", nameof(category));
        foreach (var variable in variables)
        {
            if (!EmailTemplate.IsValidName(variable))
                throw new ArgumentException($"Variável de e-mail fora do formato em {category}: letra seguida de letras ou dígitos.", nameof(variables));
            if (variable is EmailTemplateCatalog.ContentVariable or EmailTemplateCatalog.SubjectVariable)
                throw new ArgumentException($"Variável reservada ao layout em {category}: {variable}.", nameof(variables));
        }
        var declared = new EmailCategory(category, variables.ToHashSet(StringComparer.Ordinal));
        var existing = services.Select(d => d.ImplementationInstance).OfType<EmailCategory>().FirstOrDefault(c => c.Name == category);
        if (existing is not null)
        {
            if (!existing.Variables.SetEquals(declared.Variables))
                throw new InvalidOperationException($"Categoria de e-mail declarada duas vezes com variáveis diferentes: {category}.");
            return services;
        }
        services.AddSingleton(declared);
        return services;
    }
}
