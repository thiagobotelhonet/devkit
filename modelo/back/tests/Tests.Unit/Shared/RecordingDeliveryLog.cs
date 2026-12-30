using System.Collections.Concurrent;
using Shared.Messaging.Email;

namespace Tests.Unit.Shared;

/// <summary>Registro de envios falso: guarda a ordem das chamadas e pode falhar no início.</summary>
internal sealed class RecordingDeliveryLog : IEmailDeliveryLog
{
    public ConcurrentQueue<string> Calls { get; } = new();
    public ConcurrentQueue<string?> ProviderIds { get; } = new();
    public string MessageId { get; } = $"<{Guid.CreateVersion7():D}@example.test>";
    public bool FailOnBegin { get; init; }

    public Task<DeliveryAttempt> BeginAsync(string category, string idempotencyKey, string senderDomain, CancellationToken ct)
    {
        Calls.Enqueue($"Begin:{category}:{idempotencyKey}:{senderDomain}");
        if (FailOnBegin) throw new InvalidOperationException("Banco indisponível.");
        return Task.FromResult(new DeliveryAttempt(Guid.CreateVersion7(), MessageId));
    }

    public Task AcceptedAsync(Guid deliveryId, string? providerMessageId, CancellationToken ct)
    {
        Calls.Enqueue("Accepted");
        ProviderIds.Enqueue(providerMessageId);
        return Task.CompletedTask;
    }

    public Task FailedAsync(Guid deliveryId, CancellationToken ct)
    {
        Calls.Enqueue("Failed");
        return Task.CompletedTask;
    }
}
