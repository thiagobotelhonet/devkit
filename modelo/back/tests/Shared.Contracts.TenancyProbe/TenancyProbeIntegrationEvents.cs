using Shared.Contracts.Integration;

namespace Shared.Contracts.TenancyProbe;

/// <summary>Registro de teste criado num tenant; o consumidor grava o eco no tenant de origem (ADR-016, item 8).</summary>
[EventContract("tenancy-probe.record-created.v1", requiresConsumer: true)]
public sealed record ProbeRecordCreated(Guid ProbeRecordId) : IntegrationEvent;
