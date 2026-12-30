using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Module.Audit.Domain;
using Module.Audit.Shared;
using Shared.Http.Endpoints;
using Shared.Kernel.Results;

namespace Module.Audit.UseCases.RecordAccessDenial;

/// <param name="UserId">A conta da requisição recusada; compõe a chave da trava.</param>
/// <param name="AttemptedAction">O código da ação tentada; compõe a chave da trava.</param>
/// <param name="AttemptedActionName">O nome em português da ação, ou nulo quando o endpoint não o declarou.</param>
/// <param name="TraceId">O código da operação da requisição recusada.</param>
/// <param name="OccurredOn">O instante da recusa.</param>
internal sealed record RecordAccessDenialRequest(Guid UserId, string AttemptedAction, string? AttemptedActionName,
    string? TraceId, DateTimeOffset OccurredOn);

/// <param name="Recorded">Se este pedido gravou o registro.</param>
/// <param name="WindowStartedAt">O instante do registro que vale para o minuto: o gravado agora ou o que já existia.</param>
internal sealed record RecordAccessDenialResponse(bool Recorded, DateTimeOffset WindowStartedAt);

internal sealed class RecordAccessDenialValidator : AbstractValidator<RecordAccessDenialRequest>
{
    public RecordAccessDenialValidator()
    {
        // Os dois compõem a chave da trava: vazio seria contrato violado.
        RuleFor(request => request.UserId).NotEmpty().WithMessage("Conta da recusa inválida.");
        RuleFor(request => request.AttemptedAction).NotEmpty().WithMessage("Ação tentada inválida.")
            .MaximumLength(90).WithMessage("Ação tentada inválida.");
        RuleFor(request => request.AttemptedActionName).MaximumLength(200).WithMessage("Nome da ação tentada inválido.");
        RuleFor(request => request.TraceId).MaximumLength(64).WithMessage("Código da operação inválido.");
    }
}

/// <summary>
/// Só o <see cref="AccessDenialRecorder"/> grava: a identidade HTTP da requisição recusada nunca vale como autorização
/// para escrever na trilha.
/// </summary>
internal sealed class RecordAccessDenialAccessPolicy : IAccessPolicy<RecordAccessDenialRequest>
{
    public Task<bool> CanExecuteAsync(RecordAccessDenialRequest request, CancellationToken ct) =>
        Task.FromResult(AccessDenialRecordingExecution.IsActive);
}

/// <summary>
/// Grava o "Acesso negado", no máximo um por conta e ação a cada minuto contado do registro anterior (ADR-020). A trava
/// por conta e ação serializa as réplicas só onde a invariante existe, e a própria trilha é a prova do último registro:
/// não há tabela de controle.
/// </summary>
[Command("audit-access-denial:{UserId}:{AttemptedAction}")]
internal sealed class RecordAccessDenialUseCase(AuditDbContext db)
    : IUseCase<RecordAccessDenialRequest, RecordAccessDenialResponse>
{
    /// <summary>A janela em que a mesma conta e ação geram um registro só.</summary>
    internal static readonly TimeSpan Window = TimeSpan.FromMinutes(1);

    private const string LastRecordTag = "Audit.RecordAccessDenial.LastRecord";

    public async Task<Result<RecordAccessDenialResponse>> HandleAsync(RecordAccessDenialRequest request, CancellationToken cancellationToken)
    {
        var entityId = AuditRecord.AccessDenialEntityId(request.AttemptedAction);
        var windowFrom = request.OccurredOn - Window;
        var userId = request.UserId;
        var last = await db.AuditRecords.AsNoTracking().TagWith(LastRecordTag)
            .Where(r => r.UserId == userId && r.ActionCode == AccessDenialAuditActions.AccessDenied
                && r.EntityId == entityId && r.OccurredOn > windowFrom)
            .OrderByDescending(r => r.OccurredOn).Select(r => (DateTimeOffset?)r.OccurredOn).FirstOrDefaultAsync(cancellationToken);
        if (last is { } previous) return new RecordAccessDenialResponse(false, previous);

        db.AuditRecords.Add(AuditRecord.ForAccessDenial(userId, request.AttemptedAction,
            request.AttemptedActionName ?? AccessDenialDetails.UnnamedAction, request.TraceId, request.OccurredOn));
        await db.SaveChangesAsync(cancellationToken);
        return new RecordAccessDenialResponse(true, request.OccurredOn);
    }
}
