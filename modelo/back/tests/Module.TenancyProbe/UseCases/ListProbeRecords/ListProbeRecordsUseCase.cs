using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.TenancyProbe.Shared;
using Module.TenancyProbe.UseCases.CreateProbeRecord;
using Shared.Contracts.Common;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;
using Shared.WebHost.Tenancy;

namespace Module.TenancyProbe.UseCases.ListProbeRecords;

public sealed record ListProbeRecordsRequest;

public sealed record ProbeRecordListResponse(IReadOnlyList<ProbeRecordResponse> Records);

internal sealed class ListProbeRecordsUseCase(TenancyProbeDbContext db, ProbeExecutions executions) : IUseCase<ListProbeRecordsRequest, ProbeRecordListResponse>
{
    public async Task<Result<ProbeRecordListResponse>> HandleAsync(ListProbeRecordsRequest request, CancellationToken ct)
    {
        executions.Record();
        var records = await db.Records.AsNoTracking().OrderBy(r => r.Name).ThenBy(r => r.Id)
            .Select(r => new ProbeRecordResponse(r.Id, r.Name)).ToListAsync(ct);
        return new ProbeRecordListResponse(records);
    }
}

internal sealed class ListProbeRecordsAccessPolicy(ICurrentUser user) : IAccessPolicy<ListProbeRecordsRequest>
{
    public Task<bool> CanExecuteAsync(ListProbeRecordsRequest request, CancellationToken ct) => Task.FromResult(user.IsAuthenticated);
}

internal sealed class ListProbeRecordsEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("/records", async (IUseCase<ListProbeRecordsRequest, ProbeRecordListResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(new ListProbeRecordsRequest(), ct)).ToHttpResult())
            .WithName("TenancyProbeListRecords")
            .WithDescription("Sonda de teste: lista os registros do tenant da requisição.")
            .RequireTenant()
            .RequireAuthorization()
            .Produces<ProbeRecordListResponse>(StatusCodes.Status200OK);
}
