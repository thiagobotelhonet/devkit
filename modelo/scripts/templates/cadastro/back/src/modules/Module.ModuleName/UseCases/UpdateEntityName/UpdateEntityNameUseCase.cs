using FluentValidation;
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
using Shared.Http.Validation;
using Shared.Kernel.Results;

namespace Module.ModuleName.UseCases.UpdateEntityName;

/// <param name="Id">Vem da rota; o que vier no corpo é ignorado.</param>
/// <param name="Version">A versão que a pessoa leu antes de editar.</param>
public sealed record UpdateEntityNameRequest(Guid Id, string Name, bool IsActive, uint Version) : IEntityNameFields;

internal sealed class UpdateEntityNameValidator : AbstractValidator<UpdateEntityNameRequest>
{
    public UpdateEntityNameValidator() => this.CheckEntityNameFields();
}

[Command("module-route.entity-plural")]
internal sealed class UpdateEntityNameUseCase(ModuleNameDbContext db, IAuditActionScope auditActions)
    : IUseCase<UpdateEntityNameRequest, EntityNameResponse>
{
    public async Task<Result<EntityNameResponse>> HandleAsync(UpdateEntityNameRequest request, CancellationToken ct)
    {
        using var auditAction = auditActions.Declare(new AuditAction(ModuleNameAuditActions.EntityNameUpdated));
        var entity = await db.EntityPlural.TagWith("ModuleName.UpdateEntityName").SingleOrDefaultAsync(x => x.Id == request.Id, ct);
        if (entity is null) return ModuleNameErrors.EntityNameNotFound;
        if (entity.Version != request.Version) return ModuleNameErrors.EntityNameChanged;

        entity.Update(request.Name, request.IsActive);
        if (await db.EntityPlural.TagWith("ModuleName.UpdateEntityName.NameTaken")
            .AnyAsync(x => x.Id != entity.Id && x.SearchName == entity.SearchName, ct))
            return ModuleNameErrors.EntityNameNameTaken;
        await db.SaveChangesAsync(ct);
        return EntityNameResponse.From(entity);
    }
}

internal sealed class UpdateEntityNameAccessPolicy(ICurrentUser user) : IAccessPolicy<UpdateEntityNameRequest>
{
    public Task<bool> CanExecuteAsync(UpdateEntityNameRequest request, CancellationToken ct) => Task.FromResult(user.CanUseEntityPlural());
}

internal sealed class UpdateEntityNameEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPut("{{rota}}/{id:guid}", async (Guid id, UpdateEntityNameRequest request,
                IUseCase<UpdateEntityNameRequest, EntityNameResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request with { Id = id }, ct)).ToHttpResult())
            .WithName("UpdateEntityName")
            .WithSummary("Altera {{um}} {{singular}}")
            .WithDescription("""
                Altera {{um}} {{singular}}. `version` é a que veio na leitura.

                - Não existe ou foi excluíd{{o}}: `404 ModuleName.EntityNameNotFound`.
                - Outra pessoa gravou depois da leitura: `409 ModuleName.EntityNameChanged`, e nada muda.
                - Nome que já existe, sem diferenciar acento nem maiúscula: `409 ModuleName.EntityNameNameTaken`.

                **Perfil exigido:** `Administrator`.
                """)
            .WithActionName("Alterar {{singular}}")
            .WithValidation<UpdateEntityNameRequest>()
            .RequireAuthorization(Policies.Administration)
            .Produces<EntityNameResponse>()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
}
