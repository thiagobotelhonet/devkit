using Shared.Contracts.Audit;

namespace Module.Audit.UseCases.GetAuditRecord;

/// <summary><c>PreviousData</c> e <c>NewData</c> são strings JSON (conteúdo do jsonb), para o cliente renderizar o diff.</summary>
/// <remarks>
/// Os campos de ação (ADR-020) são nulos quando a escrita não declarou ação; nome e categoria são resolvidos na leitura.
/// </remarks>
public sealed record GetAuditRecordResponse(
    Guid Id,
    string Module,
    string EntityName,
    string EntityId,
    string Operation,
    string? PreviousData,
    string? NewData,
    Guid? UserId,
    string? UserName,
    string? TraceId,
    DateTimeOffset OccurredOn,
    DateTimeOffset RecordedAt,
    string? ActionCode,
    string? ActionName,
    AuditActionCategory? ActionCategory,
    string? ActionCategoryName,
    string? ActionDetail,
    Guid? AffectedScopeId);
