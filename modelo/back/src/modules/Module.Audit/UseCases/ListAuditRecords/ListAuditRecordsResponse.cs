using Shared.Contracts.Audit;

namespace Module.Audit.UseCases.ListAuditRecords;

/// <summary>Um registro da trilha, sem os dados antes e depois.</summary>
/// <remarks>
/// Os campos de ação (ADR-020) são nulos quando a escrita não declarou ação. <c>ActionName</c>, <c>ActionCategory</c> e
/// <c>ActionCategoryName</c> são resolvidos na leitura, e também ficam nulos quando o código não é mais declarado por
/// nenhum módulo; <c>ActionDetail</c> é o que aquela execução atingiu, sem dado pessoal.
/// </remarks>
public sealed record ListAuditRecordsItemResponse(
    Guid Id,
    string Module,
    string EntityName,
    string EntityId,
    string Operation,
    string? UserName,
    string? TraceId,
    DateTimeOffset OccurredOn,
    string? ActionCode,
    string? ActionName,
    AuditActionCategory? ActionCategory,
    string? ActionCategoryName,
    string? ActionDetail);
