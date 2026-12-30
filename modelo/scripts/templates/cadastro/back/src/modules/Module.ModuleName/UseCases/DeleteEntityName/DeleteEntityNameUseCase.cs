using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.ModuleName.Domain;
using Module.ModuleName.Shared;
using Shared.Contracts.Audit;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;

namespace Module.ModuleName.UseCases.DeleteEntityName;

public sealed record DeleteEntityNameRequest(Guid Id);

public sealed record DeleteEntityNameResponse(Guid Id);

/// <summary>Exclusão lógica: {{o}} {{singular}} some das telas, e a linha fica no banco com quem excluiu e quando.</summary>
[Command("module-route.entity-plural")]
internal sealed class DeleteEntityNameUseCase(ModuleNameDbContext db, IAuditActionScope auditActions)
    : IUseCase<DeleteEntityNameRequest, DeleteEntityNameResponse>
{
    public async Task<Result<DeleteEntityNameResponse>> HandleAsync(DeleteEntityNameRequest request, CancellationToken ct)
    {
        using var auditAction = auditActions.Declare(new AuditAction(ModuleNameAuditActions.EntityNameDeleted));
        var entity = await db.EntityPlural.TagWith("ModuleName.DeleteEntityName").SingleOrDefaultAsync(x => x.Id == request.Id, ct);
        if (entity is null) return ModuleNameErrors.EntityNameNotFound;
        db.EntityPlural.Remove(entity);
        await db.SaveChangesAsync(ct);
        return new DeleteEntityNameResponse(entity.Id);
    }
}

internal sealed class DeleteEntityNameAccessPolicy(ICurrentUser user) : IAccessPolicy<DeleteEntityNameRequest>
{
    public Task<bool> CanExecuteAsync(DeleteEntityNameRequest request, CancellationToken ct) => Task.FromResult(user.CanUseEntityPlural());
}

internal sealed class DeleteEntityNameEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapDelete("{{rota}}/{id:guid}", async ([AsParameters] DeleteEntityNameRequest request,
                IUseCase<DeleteEntityNameRequest, DeleteEntityNameResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToNoContentResult())
            .WithName("DeleteEntityName")
            .WithSummary("Exclui {{um}} {{singular}}")
            .WithDescription("""
                Exclui {{um}} {{singular}}, que some das telas. O nome fica livre para outr{{o}}.

                - Não existe ou já foi excluíd{{o}}: `404 ModuleName.EntityNameNotFound`.

                **Perfil exigido:** `Administrator`.
                """)
            .WithActionName("Excluir {{singular}}")
            .RequireAuthorization(Policies.Administration)
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);
}
