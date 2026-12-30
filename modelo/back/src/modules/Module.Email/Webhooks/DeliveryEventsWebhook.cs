using System.Diagnostics;
using System.Diagnostics.Metrics;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Module.Email.Shared;
using Shared.Messaging.Email;
using Shared.WebHost.Security;

namespace Module.Email.Webhooks;

/// <summary>
/// Rota pública dos avisos de entrega do fornecedor (ADR-018). Não é caso de uso: não há usuário nem recurso de negócio,
/// e a prova de origem é a assinatura, conferida sobre o corpo bruto antes de qualquer leitura do JSON. Mapeada só com <c>Email:Webhook:Enabled</c>; fora do OpenAPI.
/// </summary>
internal static class DeliveryEventsWebhook
{
    public const string Route = "/api/v1/email/delivery-events";
    public const int MaxBodyBytes = 64 * 1024;
    public const string IdHeader = "svix-id";
    public const string TimestampHeader = "svix-timestamp";
    public const string SignatureHeader = "svix-signature";

    private static readonly ActivitySource Source = new(EmailModuleTelemetry.Name);
    private static readonly Counter<long> Received = EmailModuleTelemetry.Meter.CreateCounter<long>(
        "email.delivery_events", description: "Avisos de entrega recebidos, por desfecho e tipo");

    public static void Map(IEndpointRouteBuilder endpoints) =>
        endpoints.MapPost(Route, HandleAsync).AllowAnonymous().ExcludeFromDescription();

    private static async Task<IResult> HandleAsync(HttpContext http, IOptions<EmailOptions> options, DeliveryEventProcessor processor,
        TimeProvider time, ILogger<DeliveryEventProcessor> logger, CancellationToken ct)
    {
        using var activity = Source.StartActivity("email.delivery_event", ActivityKind.Server);
        var body = await StandardWebhookSignature.ReadBodyAsync(http.Request, MaxBodyBytes, ct);
        if (body is null) return Done(activity, "rejected", "other", Results.StatusCode(StatusCodes.Status413PayloadTooLarge));

        var headers = http.Request.Headers;
        var settings = options.Value.Webhook;
        var check = StandardWebhookSignature.Verify(StandardWebhookSignature.Key(settings.SigningSecret),
            headers[IdHeader], headers[TimestampHeader], headers[SignatureHeader], body, time.GetUtcNow(), TimeSpan.FromSeconds(settings.ToleranceSeconds));
        if (check != SignatureCheck.Valid)
        {
            // Só o motivo, de uma lista fechada: cabeçalhos e corpo trazem destinatário e assunto.
            logger.LogWarning("Aviso de entrega recusado: {Reason}.", Reason(check));
            return Done(activity, "rejected", "other", Results.StatusCode(StatusCodes.Status401Unauthorized));
        }

        DeliveryEvent delivery;
        try
        {
            delivery = ResendDeliveryEventParser.Parse(body);
        }
        catch (FormatException)
        {
            return Done(activity, "invalid", "other",
                Results.Problem(statusCode: StatusCodes.Status400BadRequest, title: "Aviso de entrega inválido."));
        }
        var eventId = headers[IdHeader].ToString();
        if (eventId.Length > Domain.ProcessedDeliveryEvent.IdMaxLength)
            return Done(activity, "invalid", "other",
                Results.Problem(statusCode: StatusCodes.Status400BadRequest, title: "Aviso de entrega inválido."));
        var outcome = await processor.ProcessAsync(eventId, delivery, ct);
        return Done(activity, outcome.ToString().ToLowerInvariant(), ResendDeliveryEventParser.MetricType(delivery.Type), Results.Ok());
    }

    private static IResult Done(Activity? activity, string outcome, string type, IResult result)
    {
        activity?.SetTag("outcome", outcome);
        activity?.SetTag("type", type);
        Received.Add(1, new TagList { { "outcome", outcome }, { "type", type } });
        return result;
    }

    private static string Reason(SignatureCheck check) => check switch
    {
        SignatureCheck.MissingHeader => "missing_header",
        SignatureCheck.StaleTimestamp => "stale_timestamp",
        _ => "bad_signature",
    };
}
