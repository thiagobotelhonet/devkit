using System.Collections.Concurrent;
using System.Globalization;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Email.Domain;
using Module.Email.Shared;
using Serilog.Core;
using Serilog.Events;
using Shared.Messaging.Email;
using Xunit;

namespace Tests.Integration.Infra;

/// <summary>
/// API com o recebimento de avisos de entrega ligado e um segredo de teste (ADR-018). Assina os avisos como o
/// fornecedor e cria envios registrados para os avisos encontrarem.
/// </summary>
public sealed class WebhookApiFactory : ApiFactory
{
    public const string Route = "/api/v1/email/delivery-events";
    private static readonly byte[] Key = RandomNumberGenerator.GetBytes(32);
    public static readonly string Secret = "whsec_" + Convert.ToBase64String(Key);

    /// <summary>Logs do host a partir de Information, para o teste de privacidade.</summary>
    internal ConcurrentQueue<LogEvent> Logs { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("Email:Webhook:Enabled", "true");
        builder.UseSetting("Email:Webhook:SigningSecret", Secret);
        builder.UseSetting("Serilog:MinimumLevel:Default", "Information");
        builder.ConfigureServices(services => services.AddSingleton<ILogEventSink>(new CaptureSink(Logs)));
    }

    /// <summary>Envio registrado e aceito, com o id do fornecedor; devolve o id e o Message-ID.</summary>
    public async Task<(string ProviderId, string MessageId)> AcceptedDeliveryAsync()
    {
        var log = Services.GetRequiredService<IEmailDeliveryLog>();
        var providerId = Guid.NewGuid().ToString("D");
        var attempt = await log.BeginAsync("probe.invitation", Guid.NewGuid().ToString("D"), "example.test", CancellationToken.None);
        await log.AcceptedAsync(attempt.DeliveryId, providerId, CancellationToken.None);
        return (providerId, attempt.MessageId);
    }

    public Task<Delivery> DeliveryAsync(string providerId) => WithServiceAsync(sp => sp.GetRequiredService<EmailDbContext>()
        .Deliveries.AsNoTracking().SingleAsync(d => d.ProviderMessageId == providerId));

    public Task<int> ProcessedEventsAsync(string eventId) => WithServiceAsync(sp => sp.GetRequiredService<EmailDbContext>()
        .ProcessedDeliveryEvents.CountAsync(e => e.Id == eventId));

    /// <summary>Corpo no formato do Resend, com destinatário e assunto, como chega de verdade.</summary>
    public static string Event(string type, string? emailId, string? messageId = null, DateTimeOffset? occurredAt = null,
        string to = "ana.aviso@example.test", string subject = "Convite para acessar Empresa Aviso") => $$"""
        {"type":"{{type}}","created_at":"{{(occurredAt ?? DateTimeOffset.UtcNow).UtcDateTime:yyyy-MM-ddTHH:mm:ss.fffZ}}",
         "data":{"email_id":{{Json(emailId)}},"message_id":{{Json(messageId)}},"from":"Devkit Produto <no-reply@example.test>",
         "to":["{{to}}"],"subject":"{{subject}}","bounce":{"type":"Permanent","subType":"General"} } }
        """;

    /// <summary>Envia o aviso assinado; <paramref name="signature"/> e <paramref name="signedAt"/> trocam o que for assinado.</summary>
    public async Task<HttpResponseMessage> PostEventAsync(string body, string? eventId = null, DateTimeOffset? signedAt = null,
        string? signature = null, bool omitHeaders = false)
    {
        using var client = CreateClient();
        var id = eventId ?? "msg_" + Guid.NewGuid().ToString("N");
        var timestamp = (signedAt ?? Services.GetRequiredService<TimeProvider>().GetUtcNow()).ToUnixTimeSeconds()
            .ToString(CultureInfo.InvariantCulture);
        using var request = new HttpRequestMessage(HttpMethod.Post, Route)
        {
            Content = new ByteArrayContent(Encoding.UTF8.GetBytes(body)) { Headers = { ContentType = new MediaTypeHeaderValue("application/json") } },
        };
        if (!omitHeaders)
        {
            request.Headers.Add("svix-id", id);
            request.Headers.Add("svix-timestamp", timestamp);
            request.Headers.Add("svix-signature", signature ?? Sign(id, timestamp, body));
        }
        return await client.SendAsync(request);
    }

    public static string Sign(string id, string timestamp, string body) =>
        "v1," + Convert.ToBase64String(HMACSHA256.HashData(Key, Encoding.UTF8.GetBytes($"{id}.{timestamp}.{body}")));

    private static string Json(string? value) => value is null ? "null" : $"\"{value}\"";
}

[CollectionDefinition(Name)]
public sealed class WebhookCollection : ICollectionFixture<WebhookApiFactory> { public const string Name = "Webhook"; }
