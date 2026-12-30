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

namespace Module.ModuleName.UseCases.CreateEntityName;

public sealed record CreateEntityNameRequest(string Name, bool IsActive = true) : IEntityNameFields;

internal sealed class CreateEntityNameValidator : AbstractValidator<CreateEntityNameRequest>
{
    public CreateEntityNameValidator() => this.CheckEntityNameFields();
}

/// <summary>As três escritas do cadastro usam a mesma chave: a conferência do nome repetido vale até o fim da gravação (ARQ-14).</summary>
[Command("module-route.entity-plural")]
internal sealed class CreateEntityNameUseCase(ModuleNameDbContext db, IAuditActionScope auditActions)
    : IUseCase<CreateEntityNameRequest, EntityNameResponse>
{
    public async Task<Result<EntityNameResponse>> HandleAsync(CreateEntityNameRequest request, CancellationToken ct)
    {
        using var auditAction = auditActions.Declare(new AuditAction(ModuleNameAuditActions.EntityNameCreated));
        var entity = EntityName.Create(request.Name, request.IsActive);
        if (await db.EntityPlural.TagWith("ModuleName.CreateEntityName.NameTaken").AnyAsync(x => x.SearchName == entity.SearchName, ct))
            return ModuleNameErrors.EntityNameNameTaken;
        db.EntityPlural.Add(entity);
        await db.SaveChangesAsync(ct);
        return EntityNameResponse.From(entity);
    }
}

internal sealed class CreateEntityNameAccessPolicy(ICurrentUser user) : IAccessPolicy<CreateEntityNameRequest>
{
    public Task<bool> CanExecuteAsync(CreateEntityNameRequest request, CancellationToken ct) => Task.FromResult(user.CanUseEntityPlural());
}

internal sealed class CreateEntityNameEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPost("{{rota}}", async (CreateEntityNameRequest request,
                IUseCase<CreateEntityNameRequest, EntityNameResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToCreatedResult(x => $"/api/v1/{{caminhoDaApi}}/{x.Id}"))
            .WithName("CreateEntityName")
            .WithSummary("Cria {{um}} {{singular}}")
            .WithDescription("""
                Cria {{um}} {{singular}}. O nome é obrigatório e tem até 200 caracteres.

                - Nome que já existe, sem diferenciar acento nem maiúscula: `409 ModuleName.EntityNameNameTaken`.

                **Perfil exigido:** `Administrator`.
                """)
            .WithActionName("Criar {{singular}}")
            .WithValidation<CreateEntityNameRequest>()
            .RequireAuthorization(Policies.Administration)
            .Produces<EntityNameResponse>(StatusCodes.Status201Created)
            .ProducesProblem(StatusCodes.Status409Conflict);
}
