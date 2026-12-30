using System.Globalization;
using System.Text.Json;
using Module.Email.Domain;

namespace Module.Email.Webhooks;

/// <summary>
/// Aviso já lido: tipo, horário do evento, referências ao envio e o status correspondente (nulo para tipo ignorado).
/// Não carrega destinatário, assunto, remetente nem tags.
/// </summary>
internal sealed record DeliveryEvent(
    string Type, DateTimeOffset OccurredAt, string? EmailId, string? MessageId, DeliveryStatus? Status, string? BounceType);

/// <summary>
/// Único ponto que conhece o formato do aviso do Resend (ADR-018). Lê só os campos
/// usados; <c>data.to</c>, <c>data.subject</c>, <c>data.from</c> e <c>data.tags</c> nunca saem daqui.
/// </summary>
internal static class ResendDeliveryEventParser
{
    /// <summary>Tipos que o contador mostra pelo nome; o resto vira <c>other</c>, para a métrica ter cardinalidade fechada.</summary>
    public static readonly IReadOnlySet<string> KnownTypes = new HashSet<string>(StringComparer.Ordinal)
    {
        "email.sent", "email.delivered", "email.delivery_delayed", "email.bounced", "email.complained", "email.failed",
        "email.opened", "email.clicked",
    };

    /// <exception cref="FormatException">JSON ilegível, sem <c>type</c> ou sem <c>created_at</c>; a mensagem não traz o corpo.</exception>
    public static DeliveryEvent Parse(ReadOnlyMemory<byte> body)
    {
        try
        {
            using var document = JsonDocument.Parse(body);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) throw new FormatException("Aviso de entrega fora do formato.");
            var type = root.TryGetProperty("type", out var typeElement) && typeElement.ValueKind == JsonValueKind.String
                ? typeElement.GetString()! : throw new FormatException("Aviso de entrega sem tipo.");
            var occurredAt = root.TryGetProperty("created_at", out var created) && created.ValueKind == JsonValueKind.String
                && DateTimeOffset.TryParse(created.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var at)
                    ? at.ToUniversalTime() : throw new FormatException("Aviso de entrega sem horário.");
            var data = root.TryGetProperty("data", out var dataElement) && dataElement.ValueKind == JsonValueKind.Object ? dataElement : default;
            var status = type switch
            {
                "email.delivered" => DeliveryStatus.Delivered,
                "email.bounced" => DeliveryStatus.Bounced,
                "email.complained" => DeliveryStatus.Complained,
                _ => (DeliveryStatus?)null,
            };
            string? bounceType = null;
            if (status == DeliveryStatus.Bounced && data.ValueKind == JsonValueKind.Object
                && data.TryGetProperty("bounce", out var bounce) && bounce.ValueKind == JsonValueKind.Object)
                bounceType = Truncate(String(bounce, "type"), Delivery.BounceTypeMaxLength);
            return new DeliveryEvent(type, occurredAt, Truncate(String(data, "email_id"), Delivery.ProviderMessageIdMaxLength),
                Truncate(String(data, "message_id"), Delivery.MessageIdMaxLength), status, bounceType);
        }
        catch (JsonException)
        {
            throw new FormatException("Aviso de entrega com JSON inválido.");
        }
    }

    /// <summary>Tipo para a métrica: o nome, quando conhecido; senão <c>other</c>.</summary>
    public static string MetricType(string? type) => type is not null && KnownTypes.Contains(type) ? type : "other";

    private static string? String(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() : null;

    private static string? Truncate(string? value, int length) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Length <= length ? value : value[..length];
}
