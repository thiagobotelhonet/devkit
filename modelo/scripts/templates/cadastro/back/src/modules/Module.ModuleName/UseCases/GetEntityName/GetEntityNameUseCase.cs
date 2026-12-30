using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.ModuleName.Domain;
using Module.ModuleName.Shared;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;

namespace Module.ModuleName.UseCases.GetEntityName;

public sealed record GetEntityNameRequest(Guid Id);

internal sealed class GetEntityNameUseCase(ModuleNameDbContext db) : IUseCase<GetEntityNameRequest, EntityNameResponse>
{
    public async Task<Result<EntityNameResponse>> HandleAsync(GetEntityNameRequest request, CancellationToken ct)
    {
        var response = await db.EntityPlural.TagWith("ModuleName.GetEntityName").AsNoTracking()
            .Where(x => x.Id == request.Id)
            .Select(EntityNameResponse.Projection)
            .SingleOrDefaultAsync(ct);
        return response is null ? ModuleNameErrors.EntityNameNotFound : response;
    }
}

internal sealed class GetEntityNameAccessPolicy(ICurrentUser user) : IAccessPolicy<GetEntityNameRequest>
{
    public Task<bool> CanExecuteAsync(GetEntityNameRequest request, CancellationToken ct) => Task.FromResult(user.CanUseEntityPlural());
}

internal sealed class GetEntityNameEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("{{rota}}/{id:guid}", async ([AsParameters] GetEntityNameRequest request,
                IUseCase<GetEntityNameRequest, EntityNameResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToHttpResult())
            .WithName("GetEntityName")
            .WithSummary("Mostra {{um}} {{singular}}")
            .WithDescription("""
                Devolve {{um}} {{singular}}, com a `version` que a edição manda de volta.

                - Não existe ou foi excluíd{{o}}: `404 ModuleName.EntityNameNotFound`.

                **Perfil exigido:** `Administrator`.
                """)
            .WithActionName("Ver {{singular}}")
            .RequireAuthorization(Policies.Administration)
            .Produces<EntityNameResponse>()
            .ProducesProblem(StatusCodes.Status404NotFound);
}
