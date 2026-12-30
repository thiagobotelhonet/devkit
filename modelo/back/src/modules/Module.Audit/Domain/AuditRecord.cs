using Shared.Contracts.Audit;

namespace Module.Audit.Domain;

/// <summary>
/// Trilha de auditoria: um registro imutável por alteração de entidade em qualquer módulo.
/// NÃO herda <c>BaseEntity</c> (não sofre update, soft delete nem auto-auditoria). O <see cref="Id"/> é o Id do evento
/// <see cref="EntityChanged"/> que o originou, o que torna a persistência idempotente diante de reentregas do Outbox.
/// </summary>
public sealed class AuditRecord : global::Shared.Kernel.Entities.IImmutableRecord
{
    private AuditRecord()
    {
    }

    /// <summary>
    /// Módulo com que a trilha identifica o que este módulo grava sobre si. Repete o valor de
    /// <c>AuditDbContext.SchemaName</c>, que o <c>Domain/</c> não pode referenciar (DB-API-08); a igualdade dos dois é
    /// conferida em <c>Tests.Unit/Audit/AuditRecordTests</c>.
    /// </summary>
    public const string ModuleName = "Audit";

    /// <summary>Nome da entidade dos registros de acesso negado.</summary>
    public const string AccessDenialEntityName = "AccessDenial";

    public Guid Id { get; private set; }
    public string Module { get; private set; } = string.Empty;
    public string EntityName { get; private set; } = string.Empty;
    public string EntityId { get; private set; } = string.Empty;

    /// <summary>Inclusao, Alteracao ou Exclusao (ver <see cref="AuditOperations"/>).</summary>
    public string Operation { get; private set; } = string.Empty;

    /// <summary>JSON (jsonb) com os valores anteriores das propriedades alteradas; nulo em inclusões.</summary>
    public string? PreviousData { get; private set; }

    /// <summary>JSON (jsonb) com os valores novos (todas as propriedades em inclusões; só as alteradas nos demais casos).</summary>
    public string? NewData { get; private set; }
    public Guid? UserId { get; private set; }
    public string? UserName { get; private set; }
    public string? TraceId { get; private set; }

    /// <summary>
    /// Código da ação de negócio declarada pelo caso de uso (<see cref="AuditAction"/>, ADR-020). Nulo quando a escrita
    /// não declarou ação, inclusive em registro gravado antes da coluna existir.
    /// </summary>
    public string? ActionCode { get; private set; }

    /// <summary>
    /// Recorte de negócio afetado pela ação, quando o módulo dono declarou um. Guarda o identificador sem chave
    /// estrangeira: a trilha é global e sobrevive à remoção do recorte.
    /// </summary>
    public Guid? AffectedScopeId { get; private set; }

    /// <summary>
    /// Detalhe da ação como o módulo dono o descreveu: o que aquela execução atingiu, só com dado de organização. Nulo
    /// quando a ação não tem o que mostrar ou quando a escrita não declarou ação.
    /// </summary>
    /// <remarks>
    /// A coluna é <c>text</c>, sem limite: um limite de coluna apertado faria a gravação da trilha falhar no consumidor
    /// da Outbox — que repetiria a mensagem e pararia a trilha — em vez de apenas mostrar um texto longo.
    /// </remarks>
    public string? ActionDetail { get; private set; }

    /// <summary>Momento em que a alteração aconteceu no módulo de origem.</summary>
    public DateTimeOffset OccurredOn { get; private set; }

    /// <summary>Momento em que este módulo persistiu o registro (latência do Outbox = RecordedAt - OccurredOn).</summary>
    public DateTimeOffset RecordedAt { get; private set; }

    public static AuditRecord Create(EntityChanged eventEntity, DateTimeOffset recordedAt) => new()
    {
        Id = eventEntity.Id,
        Module = eventEntity.Module,
        EntityName = eventEntity.EntityName,
        EntityId = eventEntity.EntityId,
        Operation = eventEntity.Operation,
        PreviousData = eventEntity.PreviousData,
        NewData = eventEntity.NewData,
        UserId = eventEntity.UserId,
        UserName = eventEntity.UserName,
        TraceId = eventEntity.TraceId,
        ActionCode = eventEntity.ActionCode,
        AffectedScopeId = eventEntity.AffectedScopeId,
        ActionDetail = eventEntity.ActionDetail,
        OccurredOn = eventEntity.OccurredOn,
        RecordedAt = recordedAt,
    };

    /// <summary>A chave do registro de acesso negado: a ação tentada, que compõe o limite de um por minuto.</summary>
    public static string AccessDenialEntityId(string attemptedAction) => "Action=" + attemptedAction;

    /// <summary>
    /// O registro "Acesso negado" de uma recusa por falta do perfil exigido (ADR-020). Nasce neste módulo e não passa
    /// pelo interceptor: <c>AuditDbContext.AuditChangesEnabled</c> é falso, e a operação é sempre
    /// <see cref="AuditOperations.Insert"/>, como nos demais registros — a trilha não tem caminho de alteração.
    /// </summary>
    /// <param name="userId">A conta da requisição recusada.</param>
    /// <param name="attemptedAction">O código da ação tentada (o nome do endpoint), sem endereço nem método.</param>
    /// <param name="attemptedActionName">O nome em português da ação tentada, guardado como detalhe.</param>
    /// <param name="traceId">O código da operação, que liga o registro aos logs.</param>
    /// <param name="occurredOn">O instante da recusa.</param>
    public static AuditRecord ForAccessDenial(Guid userId, string attemptedAction, string attemptedActionName,
        string? traceId, DateTimeOffset occurredOn) => new()
    {
        Id = Guid.CreateVersion7(),
        Module = ModuleName,
        EntityName = AccessDenialEntityName,
        EntityId = AccessDenialEntityId(attemptedAction),
        Operation = AuditOperations.Insert,
        PreviousData = null,
        NewData = null,
        UserId = userId,
        // A trilha guarda o identificador de quem agiu, como o interceptor faz; nunca o nome.
        UserName = userId.ToString(),
        TraceId = traceId,
        ActionCode = AccessDenialAuditActions.AccessDenied,
        ActionDetail = attemptedActionName,
        OccurredOn = occurredOn,
        RecordedAt = occurredOn,
    };
}
