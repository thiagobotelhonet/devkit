using FluentValidation;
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
using Shared.Http.Validation;
using Shared.Kernel.Results;
using Shared.WebHost.Tenancy;

namespace Module.TenancyProbe.UseCases.UpdateProbeRecord;

public sealed class UpdateProbeRecordRequest
{
    public Guid RecordId { get; set; }
    public string Name { get; init; } = string.Empty;
}

[Command("tenancy-probe:{TenantId}")]
internal sealed class UpdateProbeRecordUseCase(TenancyProbeDbContext db, ProbeExecutions executions) : IUseCase<UpdateProbeRecordRequest, ProbeRecordResponse>
{
    public async Task<Result<ProbeRecordResponse>> HandleAsync(UpdateProbeRecordRequest request, CancellationToken ct)
    {
        executions.Record();
        var record = await db.Records.SingleOrDefaultAsync(r => r.Id == request.RecordId, ct);
        if (record is null) return ProbeErrors.RecordNotFound;
        record.Rename(request.Name);
        await db.SaveChangesAsync(ct);
        return new ProbeRecordResponse(record.Id, record.Name);
    }
}

internal sealed class UpdateProbeRecordValidator : AbstractValidator<UpdateProbeRecordRequest>
{
    public UpdateProbeRecordValidator()
    {
        RuleFor(x => x.RecordId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(ProbeRecord.NameMaxLength);
    }
}

internal sealed class UpdateProbeRecordAccessPolicy(ICurrentUser user) : IAccessPolicy<UpdateProbeRecordRequest>
{
    public Task<bool> CanExecuteAsync(UpdateProbeRecordRequest request, CancellationToken ct) => Task.FromResult(user.IsAuthenticated);
}

internal sealed class UpdateProbeRecordEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPut("/records/{recordId:guid}", async (UpdateProbeRecordRequest request, IUseCase<UpdateProbeRecordRequest, ProbeRecordResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToHttpResult())
            .WithName("TenancyProbeUpdateRecord")
            .WithDescription("Sonda de teste: renomeia um registro do tenant da requisição.")
            .RequireTenant()
            .WithValidation<UpdateProbeRecordRequest>()
            .RequireAuthorization()
            .Produces<ProbeRecordResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound);
}
