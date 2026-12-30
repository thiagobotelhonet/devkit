using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.TenancyProbe.Domain;
using Module.TenancyProbe.Shared;
using Module.TenancyProbe.UseCases.CreateProbeRecord;
using Shared.Contracts.Common;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;
using Shared.WebHost.Tenancy;

namespace Module.TenancyProbe.UseCases.GetProbeRecord;

public sealed record GetProbeRecordRequest(Guid RecordId);

/// <summary>Registro de outro tenant, por identificador válido, responde 404 (ADR-016, "Respostas HTTP").</summary>
internal sealed class GetProbeRecordUseCase(TenancyProbeDbContext db, ProbeExecutions executions) : IUseCase<GetProbeRecordRequest, ProbeRecordResponse>
{
    public async Task<Result<ProbeRecordResponse>> HandleAsync(GetProbeRecordRequest request, CancellationToken ct)
    {
        executions.Record();
        var record = await db.Records.AsNoTracking().Where(r => r.Id == request.RecordId)
            .Select(r => new ProbeRecordResponse(r.Id, r.Name)).SingleOrDefaultAsync(ct);
        return record is null ? ProbeErrors.RecordNotFound : record;
    }
}

internal sealed class GetProbeRecordAccessPolicy(ICurrentUser user) : IAccessPolicy<GetProbeRecordRequest>
{
    public Task<bool> CanExecuteAsync(GetProbeRecordRequest request, CancellationToken ct) => Task.FromResult(user.IsAuthenticated);
}

internal sealed class GetProbeRecordEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("/records/{recordId:guid}", async (Guid recordId, IUseCase<GetProbeRecordRequest, ProbeRecordResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(new GetProbeRecordRequest(recordId), ct)).ToHttpResult())
            .WithName("TenancyProbeGetRecord")
            .WithDescription("Sonda de teste: lê um registro do tenant da requisição.")
            .RequireTenant()
            .RequireAuthorization()
            .Produces<ProbeRecordResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound);
}
