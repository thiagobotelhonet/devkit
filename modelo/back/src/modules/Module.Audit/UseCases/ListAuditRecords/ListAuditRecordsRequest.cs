using Shared.Contracts.Audit;

namespace Module.Audit.UseCases.ListAuditRecords;

/// <summary>Filtros de consulta da trilha de auditoria (query string). Todos opcionais; combinados com AND.</summary>
/// <remarks>
/// Os filtros de ação (ADR-020): <c>ActionCode</c> é o código exato de uma ação declarada por um módulo;
/// <c>ActionCategory</c> vale como o conjunto dos códigos da categoria; <c>AffectedScopeId</c> é o recorte afetado,
/// como o módulo dono o declarou.
/// </remarks>
public sealed record ListAuditRecordsRequest(
    string? Module,
    string? EntityName,
    string? EntityId,
    Guid? UserId,
    string? Operation,
    DateTimeOffset? OccurredFrom,
    DateTimeOffset? OccurredUntil,
    int Page = 1,
    int PageSize = 20,
    string? SortBy = null,
    global::Shared.Contracts.Common.SortDirection Direction = global::Shared.Contracts.Common.SortDirection.Desc,
    string? ActionCode = null,
    AuditActionCategory? ActionCategory = null,
    Guid? AffectedScopeId = null);
