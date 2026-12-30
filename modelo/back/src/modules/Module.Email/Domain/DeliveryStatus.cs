namespace Module.Email.Domain;

/// <summary>Status de um envio (ADR-018).</summary>
public enum DeliveryStatus
{
    /// <summary>Tentativa iniciada, ainda sem aceite do servidor.</summary>
    Pending,

    /// <summary>O servidor aceitou a mensagem.</summary>
    Accepted,

    /// <summary>O fornecedor avisou que a mensagem foi entregue.</summary>
    Delivered,

    /// <summary>O servidor do destinatário devolveu a mensagem.</summary>
    Bounced,

    /// <summary>A pessoa marcou a mensagem como spam.</summary>
    Complained,
}

/// <summary>
/// Ordem dos status: um status só substitui outro de ordem menor, então o registro nunca regride. Devolução e reclamação
/// têm a mesma ordem: a primeira que chegar fica, e as duas substituem a entrega.
/// </summary>
public static class DeliveryStatusOrder
{
    public static short Rank(DeliveryStatus status) => status switch
    {
        DeliveryStatus.Pending => 0,
        DeliveryStatus.Accepted => 1,
        DeliveryStatus.Delivered => 2,
        DeliveryStatus.Bounced or DeliveryStatus.Complained => 3,
        _ => throw new ArgumentOutOfRangeException(nameof(status)),
    };

    /// <summary>Se o status <paramref name="next"/> substitui o <paramref name="current"/>.</summary>
    public static bool Advances(DeliveryStatus current, DeliveryStatus next) => Rank(next) > Rank(current);
}
