using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Module.Email.Webhooks;
using Shared.Data;
using Shared.Messaging.Email;
using Shared.WebHost.Modules;

namespace Module.Email.Shared;

/// <summary>
/// Módulo de infraestrutura do envio de e-mail (ADR-018), no molde do Audit: registro de cada envio,
/// avisos de entrega do fornecedor e retenção. Não tem caso de uso nem regra de negócio; o envio em si continua genérico
/// em <c>Shared.Messaging</c>, que grava aqui pelo contrato <see cref="IEmailDeliveryLog"/>.
/// </summary>
public sealed class EmailModule : IModule
{
    public string Name => EmailDbContext.SchemaName;
    public ModuleKind Kind => ModuleKind.Platform;

    public string RoutePrefix => "email";
    public string Description => """
        Registro dos e-mails enviados pela API, um por categoria e chave de idempotência, com tentativas, horários e status
        (`Pending`, `Accepted`, `Delivered`, `Bounced`, `Complained`). Não guarda endereço, assunto nem corpo; o
        destinatário é encontrado pelo módulo que pediu o envio, a partir da chave. Os registros saem depois de
        `Email:RetentionDays` (90 dias por padrão). Não há rota de consulta: a operação consulta pelo banco.

        Com `Email:Webhook:Enabled`, recebe em `POST /api/v1/email/delivery-events` os avisos assinados do fornecedor
        (entrega, devolução, reclamação). A rota é pública, fora desta documentação, e só aceita aviso com assinatura válida.
        """;

    public void ConfigureServices(IHostApplicationBuilder builder)
    {
        builder.AddModuleDbContext<EmailDbContext>(EmailDbContext.SchemaName);
        // Registro e retenção só na API em execução, como o envio (AddSharedEmail); migrate e bootstrap não enviam.
        if (!string.IsNullOrEmpty(builder.Configuration["Host:Command"])) return;
        builder.Services.AddSingleton<IEmailDeliveryLog, EmailDeliveryLog>();
        builder.Services.AddScoped<DeliveryEventProcessor>();
        builder.Services.AddSingleton<EmailRetentionService>();
        builder.Services.AddHostedService(provider => provider.GetRequiredService<EmailRetentionService>());
    }

    /// <summary>A rota dos avisos só existe com o recebimento ligado; desligada, responde 404.</summary>
    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        if (endpoints.ServiceProvider.GetService<IOptions<EmailOptions>>()?.Value.Webhook.Enabled == true)
            DeliveryEventsWebhook.Map(endpoints);
    }
}
