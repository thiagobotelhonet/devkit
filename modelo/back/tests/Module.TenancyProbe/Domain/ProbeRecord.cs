using Shared.Contracts.TenancyProbe;
using Shared.Kernel.Entities;
using Shared.Kernel.Results;
using Shared.Kernel.Tenancy;

namespace Module.TenancyProbe.Domain;

/// <summary>Registro de teste de um tenant (ADR-016). O <see cref="TenantId"/> nunca vem do request.</summary>
public sealed class ProbeRecord : BaseEntity, ITenantEntity
{
    public const int NameMaxLength = 100;

    private ProbeRecord()
    {
    }

    public Guid TenantId { get; private set; }

    public string Name { get; private set; } = string.Empty;

    public static ProbeRecord Create(string name)
    {
        var record = new ProbeRecord { Name = name };
        record.RecordEvent(new ProbeRecordCreated(record.Id));
        return record;
    }

    public void Rename(string name) => Name = name;
}

/// <summary>Eco gravado pelo consumidor do evento, para provar que ele grava no tenant de origem.</summary>
public sealed class ProbeRecordEcho : BaseEntity, ITenantEntity
{
    private ProbeRecordEcho()
    {
    }

    public Guid TenantId { get; private set; }

    public Guid ProbeRecordId { get; private set; }

    public static ProbeRecordEcho Of(Guid probeRecordId) => new() { ProbeRecordId = probeRecordId };
}

public static class ProbeErrors
{
    public static readonly Error RecordNotFound = Error.NotFound("TenancyProbe.RecordNotFound", "Registro não encontrado.");
    public static readonly Error NameTaken = Error.Conflict("TenancyProbe.NameTaken", "Já existe um registro com esse nome.");
}
