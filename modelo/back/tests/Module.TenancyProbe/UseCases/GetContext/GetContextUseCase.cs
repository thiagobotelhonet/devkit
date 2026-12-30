using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Module.TenancyProbe.Shared;
using Shared.Contracts.Common;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;
using Shared.Kernel.Tenancy;
using Shared.WebHost.Tenancy;

namespace Module.TenancyProbe.UseCases.GetContext;

public sealed record GetContextRequest;

/// <summary>Tenant, origem e membro que o caso de uso enxergou.</summary>
public sealed record ProbeContextResponse(Guid? TenantId, TenantOrigin? Origin, Guid? MemberId);

/// <summary>Devolve o tenant do contexto, sem ler tabela: prova a resolução do cabeçalho isolada das barreiras de dado.</summary>
internal sealed class GetContextUseCase(ICurrentTenant tenant, ProbeExecutions executions) : IUseCase<GetContextRequest, ProbeContextResponse>
{
    public Task<Result<ProbeContextResponse>> HandleAsync(GetContextRequest request, CancellationToken ct)
    {
        executions.Record();
        return Task.FromResult<Result<ProbeContextResponse>>(
            new ProbeContextResponse(tenant.Id, tenant.Origin, tenant.MemberId));
    }
}

internal sealed class GetContextAccessPolicy(ICurrentUser user) : IAccessPolicy<GetContextRequest>
{
    public Task<bool> CanExecuteAsync(GetContextRequest request, CancellationToken ct) => Task.FromResult(user.IsAuthenticated);
}

internal sealed class GetContextEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("/context", async (IUseCase<GetContextRequest, ProbeContextResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(new GetContextRequest(), ct)).ToHttpResult())
            .WithName("TenancyProbeGetContext")
            .WithDescription("Sonda de teste: devolve o tenant resolvido para a requisição.")
            .RequireAuthorization()
            .RequireTenant()
            .Produces<ProbeContextResponse>(StatusCodes.Status200OK);
}
