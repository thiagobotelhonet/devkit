namespace Module.Email.Domain;

/// <summary>
/// Aviso de entrega já aplicado, guardado só pelo identificador, para descartar a repetição. O fornecedor reenvia o
/// mesmo aviso com o mesmo identificador; sem dado pessoal.
/// </summary>
public sealed class ProcessedDeliveryEvent
{
    public const int IdMaxLength = 128;

    private ProcessedDeliveryEvent() { }

    public string Id { get; private set; } = "";
    public DateTimeOffset ReceivedAt { get; private set; }
}
