using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.AuthorizationProbe.Domain;
using Module.AuthorizationProbe.Shared;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Http.Validation;
using Shared.Kernel.Results;
using Shared.WebHost.Tenancy;

namespace Module.AuthorizationProbe.UseCases.WriteProbeScreen;

public sealed record WriteProbeScreenRequest(string Name);

public sealed record ProbeScreenRecordResponse(Guid Id, string Name);

/// <summary>
/// Escrita na tela de prova. Tem <c>[Command]</c>, então o modo exigido é Escrita: a concessão em Leitura é recusada e
/// nada é gravado (ADR-021).
/// </summary>
[Screen(AuthorizationProbeModule.ProbeScreenCode)]
[Command("authorization-probe:{TenantId}")]
internal sealed class WriteProbeScreenUseCase(AuthorizationProbeDbContext db, ScreenProbeExecutions executions)
    : IUseCase<WriteProbeScreenRequest, ProbeScreenRecordResponse>
{
    public async Task<Result<ProbeScreenRecordResponse>> HandleAsync(WriteProbeScreenRequest request, CancellationToken ct)
    {
        executions.Record();
        if (await db.Records.TagWith("AuthorizationProbe.WriteProbeScreen.NameTaken").AnyAsync(r => r.Name == request.Name, ct))
            return AuthorizationProbeErrors.NameTaken;
        var record = ScreenProbeRecord.Create(request.Name);
        db.Records.Add(record);
        await db.SaveChangesAsync(ct);
        return new ProbeScreenRecordResponse(record.Id, record.Name);
    }
}

internal sealed class WriteProbeScreenValidator : AbstractValidator<WriteProbeScreenRequest>
{
    public WriteProbeScreenValidator() =>
        RuleFor(x => x.Name).NotEmpty().MaximumLength(ScreenProbeRecord.NameMaxLength);
}

internal sealed class WriteProbeScreenAccessPolicy(ScreenAccessRule<WriteProbeScreenRequest> screens)
    : IAccessPolicy<WriteProbeScreenRequest>
{
    public Task<bool> CanExecuteAsync(WriteProbeScreenRequest request, CancellationToken ct) => screens.CanUseAsync(ct);
}

internal sealed class WriteProbeScreenEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPost("/records", async (WriteProbeScreenRequest request,
                IUseCase<WriteProbeScreenRequest, ProbeScreenRecordResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct))
                    .ToCreatedResult(r => $"/api/v1/authorization-probe/records/{r.Id}"))
            .WithName("AuthorizationProbeWriteScreen")
            .WithDescription("Sonda de teste: grava na tela de prova, exigindo Escrita.")
            .RequireTenant()
            .WithValidation<WriteProbeScreenRequest>()
            .RequireAuthorization()
            .Produces<ProbeScreenRecordResponse>(StatusCodes.Status201Created);
}
