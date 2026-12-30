using Module.TenancyProbe.Domain;
using Shared.Contracts.TenancyProbe;
using Shared.Contracts.Integration;
using Shared.Messaging;

namespace Module.TenancyProbe.Shared.Handlers;

/// <summary>Grava o eco do registro criado: prova que o consumidor roda no tenant de origem do evento (ADR-016, item 8).</summary>
[InboxConsumer("tenancy-probe.record-created")]
internal sealed class ProbeRecordCreatedHandler(TenancyProbeDbContext db) : IIntegrationEventHandler<ProbeRecordCreated>
{
    public async Task HandleAsync(ProbeRecordCreated integrationEvent, CancellationToken cancellationToken)
    {
        var echo = ProbeRecordEcho.Of(integrationEvent.ProbeRecordId);
        db.Echoes.Add(echo);
        await db.SaveChangesAsync(cancellationToken);
    }
}
