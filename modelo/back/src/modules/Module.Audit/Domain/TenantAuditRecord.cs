using Shared.Kernel.Tenancy;

namespace Module.Audit.Domain;

/// <summary>
/// Trilha de dado de tenant (ADR-016, item 8): um registro imutável por alteração de entidade de tenant num módulo que
/// liga a auditoria. Tem as colunas de <see cref="AuditRecord"/> mais o <see cref="TenantId"/>, e fica sob RLS: só o
/// tenant de origem lê o registro. O <c>EntityChangedHandler</c> grava por SQL a partir do evento, como na trilha da
/// plataforma.
/// </summary>
/// <remarks>
/// Tabela separada da trilha da plataforma de propósito: a <c>AuditRecords</c> continua sem RLS e sem dado de tenant, e
/// as consultas da plataforma não mudam. O <see cref="Id"/> é o do evento, o que torna a gravação idempotente diante de
/// reentregas da Outbox, e o runtime só tem <c>SELECT</c> e <c>INSERT</c> na tabela.
/// </remarks>
public sealed class TenantAuditRecord : global::Shared.Kernel.Entities.IImmutableRecord, ITenantEntity
{
    private TenantAuditRecord()
    {
    }

    public Guid Id { get; private set; }
    public Guid TenantId { get; private set; }
    public string Module { get; private set; } = string.Empty;
    public string EntityName { get; private set; } = string.Empty;
    public string EntityId { get; private set; } = string.Empty;
    public string Operation { get; private set; } = string.Empty;
    public string? PreviousData { get; private set; }
    public string? NewData { get; private set; }
    public Guid? UserId { get; private set; }
    public string? UserName { get; private set; }
    public string? TraceId { get; private set; }

    /// <summary>Código da ação de negócio declarada, como em <see cref="AuditRecord.ActionCode"/>.</summary>
    public string? ActionCode { get; private set; }

    /// <summary>Recorte afetado pela ação, como em <see cref="AuditRecord.AffectedScopeId"/>.</summary>
    public Guid? AffectedScopeId { get; private set; }

    /// <summary>Detalhe da ação, como em <see cref="AuditRecord.ActionDetail"/>; coluna <c>text</c> pelo mesmo motivo.</summary>
    public string? ActionDetail { get; private set; }
    public DateTimeOffset OccurredOn { get; private set; }
    public DateTimeOffset RecordedAt { get; private set; }
}
