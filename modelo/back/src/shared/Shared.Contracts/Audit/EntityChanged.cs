using Shared.Contracts.Integration;

namespace Shared.Contracts.Audit;

/// <summary>
/// Emitido automaticamente pela infraestrutura de dados a cada Insert/Update/Delete(soft) de qualquer entidade auditável.
/// Consumido pelo módulo Audit, que persiste o registro no seu próprio schema.
/// </summary>
/// <param name="Module">Módulo de origem da alteração.</param>
/// <param name="EntityName">Nome da entidade alterada.</param>
/// <param name="EntityId">Chave da entidade, no formato <c>&lt;Chave&gt;=&lt;valor&gt;</c>.</param>
/// <param name="Operation">Operação técnica: <c>Insert</c>, <c>Update</c> ou <c>Delete</c>.</param>
/// <param name="PreviousData">Valores anteriores dos campos liberados, em JSON; nulo no insert.</param>
/// <param name="NewData">Valores novos dos campos liberados, em JSON; nulo no delete.</param>
/// <param name="UserId">Identificador de quem agiu; nulo na alteração automática.</param>
/// <param name="UserName">Quem agiu como a infraestrutura o conhece: o identificador em texto, ou <c>system</c>.</param>
/// <param name="TraceId">Correlação com os logs e traces da requisição que originou a alteração.</param>
/// <param name="ActionCode">
/// Código da <see cref="AuditAction"/> declarada pelo caso de uso, quando houve declaração (ADR-020). <strong>Opcional
/// por compatibilidade</strong>: o evento trafega pela Outbox, e mensagem gravada antes deste campo existir precisa
/// continuar sendo desserializada e processada.
/// </param>
/// <param name="AffectedScopeId">
/// Recorte de negócio afetado pela ação declarada, quando houver. Opcional pelo mesmo motivo de <paramref name="ActionCode"/>.
/// </param>
/// <param name="ActionDetail">
/// Detalhe da ação declarada (<see cref="AuditAction.Detail"/>): o que esta execução atingiu, só com dado de
/// organização. Opcional pelo mesmo motivo de <paramref name="ActionCode"/>. A infraestrutura não interpreta o texto.
/// </param>
/// <param name="TenantId">
/// Tenant da entidade alterada, quando ela é dado de tenant: o registro vai para a trilha de tenant, sob RLS, e não para
/// a trilha da plataforma (ADR-016, item 8). Nulo para dado global, inclusive o gravado dentro de um tenant.
/// <strong>Opcional por compatibilidade</strong>: o evento trafega pela Outbox, e mensagem gravada antes do campo
/// existir segue para a trilha da plataforma.
/// </param>
[EventContract("audit.entity-changed.v1", requiresConsumer: true)]
public sealed record EntityChanged(
    string Module,
    string EntityName,
    string EntityId,
    string Operation,
    string? PreviousData,
    string? NewData,
    Guid? UserId,
    string? UserName,
    string? TraceId,
    string? ActionCode = null,
    Guid? AffectedScopeId = null,
    string? ActionDetail = null,
    Guid? TenantId = null) : IntegrationEvent;

public static class AuditOperations
{
    public const string Insert = "Insert";
    public const string Update = "Update";
    public const string Delete = "Delete";
}
