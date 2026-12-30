using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.TenancyProbe.Domain;
using Module.TenancyProbe.Shared;
using Shared.Contracts.Common;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Http.Validation;
using Shared.Kernel.Results;
using Shared.Kernel.Tenancy;
using Shared.WebHost.Tenancy;

namespace Module.TenancyProbe.UseCases.CreateProbeRecord;

public sealed record CreateProbeRecordRequest(string Name);

public sealed record ProbeRecordResponse(Guid Id, string Name);

/// <summary>Grava um registro no tenant da requisição. Só escritas do mesmo tenant fazem fila (ADR-016, item 7).</summary>
[Command("tenancy-probe:{TenantId}")]
internal sealed class CreateProbeRecordUseCase(TenancyProbeDbContext db, ProbeExecutions executions)
    : IUseCase<CreateProbeRecordRequest, ProbeRecordResponse>
{
    public async Task<Result<ProbeRecordResponse>> HandleAsync(CreateProbeRecordRequest request, CancellationToken ct)
    {
        executions.Record();
        if (await db.Records.AnyAsync(r => r.Name == request.Name, ct)) return ProbeErrors.NameTaken;
        var record = ProbeRecord.Create(request.Name);
        db.Records.Add(record);
        await db.SaveChangesAsync(ct);
        return new ProbeRecordResponse(record.Id, record.Name);
    }
}

internal sealed class CreateProbeRecordValidator : AbstractValidator<CreateProbeRecordRequest>
{
    public CreateProbeRecordValidator() => RuleFor(x => x.Name).NotEmpty().MaximumLength(ProbeRecord.NameMaxLength);
}

/// <summary>
/// Conta autenticada, ou execução da própria aplicação dentro de um tenant (origem <c>System</c>), como um consumidor de
/// evento faria: é o caminho que a reconferência sob a trava não percorre.
/// </summary>
internal sealed class CreateProbeRecordAccessPolicy(ICurrentUser user, ICurrentTenant tenant) : IAccessPolicy<CreateProbeRecordRequest>
{
    public Task<bool> CanExecuteAsync(CreateProbeRecordRequest request, CancellationToken ct) =>
        Task.FromResult(user.IsAuthenticated || tenant.Origin == TenantOrigin.System);
}

internal sealed class CreateProbeRecordEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPost("/records", async (CreateProbeRecordRequest request, IUseCase<CreateProbeRecordRequest, ProbeRecordResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToCreatedResult(r => $"/api/v1/tenancy-probe/records/{r.Id}"))
            .WithName("TenancyProbeCreateRecord")
            .WithDescription("Sonda de teste: grava um registro no tenant da requisição.")
            .RequireTenant()
            .WithValidation<CreateProbeRecordRequest>()
            .RequireAuthorization()
            .Produces<ProbeRecordResponse>(StatusCodes.Status201Created);
}
