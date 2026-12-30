using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.AuthorizationProbe.Shared;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;
using Shared.WebHost.Tenancy;

namespace Module.AuthorizationProbe.UseCases.ReadProbeScreen;

public sealed record ReadProbeScreenRequest;

public sealed record ProbeScreenListResponse(IReadOnlyList<string> Names);

/// <summary>
/// Consulta da tela de prova. Sem <c>[Command]</c>, então o modo exigido é Leitura: a concessão em Leitura basta, e a
/// em Escrita também, porque Escrita contém Leitura (ADR-021).
/// </summary>
[Screen(AuthorizationProbeModule.ProbeScreenCode)]
internal sealed class ReadProbeScreenUseCase(AuthorizationProbeDbContext db, ScreenProbeExecutions executions)
    : IUseCase<ReadProbeScreenRequest, ProbeScreenListResponse>
{
    public async Task<Result<ProbeScreenListResponse>> HandleAsync(ReadProbeScreenRequest request, CancellationToken ct)
    {
        executions.Record();
        var names = await db.Records.AsNoTracking().TagWith("AuthorizationProbe.ReadProbeScreen")
            .OrderBy(r => r.Name).Select(r => r.Name).ToListAsync(ct);
        return new ProbeScreenListResponse(names);
    }
}

/// <summary>Toda a decisão vem da tela declarada no caso de uso: a policy não repete o código nem o modo.</summary>
internal sealed class ReadProbeScreenAccessPolicy(ScreenAccessRule<ReadProbeScreenRequest> screens)
    : IAccessPolicy<ReadProbeScreenRequest>
{
    public Task<bool> CanExecuteAsync(ReadProbeScreenRequest request, CancellationToken ct) => screens.CanUseAsync(ct);
}

internal sealed class ReadProbeScreenEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("/records", async (IUseCase<ReadProbeScreenRequest, ProbeScreenListResponse> useCase,
                CancellationToken ct) =>
                (await useCase.HandleAsync(new ReadProbeScreenRequest(), ct)).ToHttpResult())
            .WithName("AuthorizationProbeReadScreen")
            .WithDescription("Sonda de teste: consulta a tela de prova, exigindo Leitura.")
            .RequireTenant()
            .RequireAuthorization()
            .Produces<ProbeScreenListResponse>(StatusCodes.Status200OK);
}
