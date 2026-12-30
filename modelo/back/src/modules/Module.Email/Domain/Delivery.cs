namespace Module.Email.Domain;

/// <summary>
/// Registro de um envio de e-mail, um por (categoria, chave de idempotência) (ADR-018). Sem endereço, assunto nem corpo:
/// o destinatário é encontrado pelo módulo que pediu o envio, a partir da chave. Escrito só por SQL de infraestrutura,
/// com atualização condicional que nunca regride o status; por isso não há métodos de transição aqui.
/// </summary>
public sealed class Delivery
{
    public const int CategoryMaxLength = 64;
    public const int IdempotencyKeyMaxLength = 256;
    public const int MessageIdMaxLength = 320;
    public const int ProviderMessageIdMaxLength = 64;
    public const int StatusMaxLength = 16;
    public const int BounceTypeMaxLength = 16;

    private Delivery() { }

    public Guid Id { get; private set; }
    public string Category { get; private set; } = "";
    public string IdempotencyKey { get; private set; } = "";
    public string MessageId { get; private set; } = "";
    public string? ProviderMessageId { get; private set; }
    public DeliveryStatus Status { get; private set; }
    public short StatusRank { get; private set; }
    public string? BounceType { get; private set; }
    public int Attempts { get; private set; }
    public int FailedAttempts { get; private set; }
    public DateTimeOffset FirstAttemptAt { get; private set; }
    public DateTimeOffset LastAttemptAt { get; private set; }
    public DateTimeOffset? LastFailureAt { get; private set; }
    public DateTimeOffset? AcceptedAt { get; private set; }

    /// <summary>Horário do status atual; no aviso do fornecedor, o horário do evento. Base da retenção.</summary>
    public DateTimeOffset StatusAt { get; private set; }
}
