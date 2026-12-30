namespace Shared.Messaging.Email;

/// <summary>
/// Registro de cada envio, por (categoria, chave de idempotência), sem endereço, assunto nem corpo (ADR-018).
/// Cada chamada usa conexão e transação próprias e confirma sozinha: nunca participa da transação de quem pediu o
/// envio, para que um rollback do handler não apague o registro de um e-mail que já saiu.
/// </summary>
public interface IEmailDeliveryLog
{
    /// <summary>
    /// Registra uma tentativa: cria o registro na primeira (<c>Pending</c>) ou soma a tentativa no existente. Devolve o
    /// identificador e o <c>Message-ID</c> do envio, estáveis entre as tentativas.
    /// </summary>
    Task<DeliveryAttempt> BeginAsync(string category, string idempotencyKey, string senderDomain, CancellationToken ct);

    /// <summary>
    /// O servidor aceitou a mensagem: passa a <c>Accepted</c> se o status ainda for anterior a ele (nunca regride) e guarda
    /// o identificador do fornecedor, quando a resposta trouxer um.
    /// </summary>
    Task AcceptedAsync(Guid deliveryId, string? providerMessageId, CancellationToken ct);

    /// <summary>O servidor recusou a tentativa: conta a falha sem mudar o status; a Outbox tenta de novo.</summary>
    Task FailedAsync(Guid deliveryId, CancellationToken ct);
}

/// <param name="DeliveryId">Identificador do registro.</param>
/// <param name="MessageId">Valor do cabeçalho <c>Message-ID</c>, com os sinais de menor e maior.</param>
public sealed record DeliveryAttempt(Guid DeliveryId, string MessageId);

/// <summary>Sem módulo de registro na composição: o envio segue com um <c>Message-ID</c> próprio e nada é gravado.</summary>
internal sealed class NullEmailDeliveryLog : IEmailDeliveryLog
{
    public Task<DeliveryAttempt> BeginAsync(string category, string idempotencyKey, string senderDomain, CancellationToken ct)
    {
        var id = Guid.CreateVersion7();
        return Task.FromResult(new DeliveryAttempt(id, $"<{id:D}@{senderDomain}>"));
    }

    public Task AcceptedAsync(Guid deliveryId, string? providerMessageId, CancellationToken ct) => Task.CompletedTask;

    public Task FailedAsync(Guid deliveryId, CancellationToken ct) => Task.CompletedTask;
}
