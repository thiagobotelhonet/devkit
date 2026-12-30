using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;
using Module.Identity.Shared;
using Shared.Contracts.Common;
using Shared.Contracts.Audit;
using Module.Identity.Domain;
namespace Module.Identity.UseCases.UpdateUserAccess;
public sealed record UpdateUserAccessRequest(Guid UserId, bool IsActive, bool RevokeTokens);
public sealed record UpdateUserAccessResponse(Guid Id, bool IsActive, DateTimeOffset TokensValidAfter);
[Command]
internal sealed class UpdateUserAccessUseCase(IdentityDbContext db, ICurrentUser actor, TimeProvider time,
    IAuditActionScope auditActions)
    : IUseCase<UpdateUserAccessRequest, UpdateUserAccessResponse>
{
    public async Task<Result<UpdateUserAccessResponse>> HandleAsync(UpdateUserAccessRequest request, CancellationToken ct)
    {
        if (request.UserId == actor.Id && !request.IsActive)
            return Error.Conflict("Identity.SelfDeactivation", "Use outro administrador para desativar esta conta.");
        var user = await db.Users.SingleOrDefaultAsync(x => x.Id == request.UserId, ct);
        if (user is null) return Error.NotFound("Identity.NotFound", "Usuário não encontrado.");
        // Ativo com revokeTokens é "Encerrar sessões", que não mexe na situação: se outro administrador desativou a pessoa
        // com a confirmação já aberta, o pedido é recusado em vez de reativá-la (RN-UP-47).
        if (request is { IsActive: true, RevokeTokens: true } && !user.IsActive)
            return Error.Conflict("Identity.NotActive", "Esta conta não está mais ativa: outro administrador a desativou. Não há sessão para encerrar.");
        // Desativar encerra as sessões sempre, mesmo com revokeTokens falso: a regra não pode depender do corpo da
        // requisição. Sem o corte, um token emitido antes da desativação voltaria a valer na reativação.
        var revokeBefore = !request.IsActive || request.RevokeTokens ? time.GetUtcNow() : user.TokensValidAfter;
        // A intenção depende do estado anterior: a mesma coluna muda em "desativado" e em "reativado" (ADR-020). Com a
        // conta ativa e sem revogação, nada muda e nenhum registro sai, então o código declarado não aparece.
        using var auditAction = auditActions.Declare(new AuditAction(
            !request.IsActive ? IdentityAuditActions.UserDeactivated
            : user.IsActive ? IdentityAuditActions.UserSessionsRevoked
            : IdentityAuditActions.UserReactivated));
        user.UpdateAccess(request.IsActive, revokeBefore);
        await db.SaveChangesAsync(ct);
        return new UpdateUserAccessResponse(user.Id, user.IsActive, user.TokensValidAfter);
    }
}
/// <summary>
/// Somente administrador com conta local ativa ativa, desativa ou revoga acesso. A policy roda sob a trava do comando:
/// quem foi desativado por outro administrador entre a autenticação e a trava é recusado, e dois administradores que se
/// desativam ao mesmo tempo não ficam os dois inativos.
/// </summary>
internal sealed class UpdateUserAccessAccessPolicy(ActiveAdministrator administrator) : IAccessPolicy<UpdateUserAccessRequest>
{
    public Task<bool> CanExecuteAsync(UpdateUserAccessRequest request, CancellationToken ct) =>
        administrator.IsActorAsync("Identity.UpdateUserAccess.Access", ct);
}
internal sealed class UpdateUserAccessEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPut("/users/{userId:guid}/access", async (Guid userId, UpdateUserAccessRequest request,
            IUseCase<UpdateUserAccessRequest, UpdateUserAccessResponse> useCase, CancellationToken ct) =>
            (await useCase.HandleAsync(request with { UserId = userId }, ct)).ToHttpResult())
        .WithName("UpdateUserAccess")
        .WithDescription("""
            Altera o acesso de uma conta local. `isActive` define se a conta pode entrar. Desativar encerra as sessões sempre: os tokens emitidos antes deste momento deixam de ser aceitos, mesmo com `revokeTokens` falso. Com `isActive` verdadeiro, `revokeTokens` falso reativa a conta e mantém o corte como estava; verdadeiro encerra as sessões de uma conta ativa, sem mudar a situação.

            - Um administrador não desativa a própria conta: `409 Identity.SelfDeactivation`.
            - Encerrar as sessões de uma conta desativada: `409 Identity.NotActive`. Ela continua desativada.
            - Conta inexistente: `404 Identity.NotFound`.
            - Quem executa precisa do perfil `Administrator` e de conta local ativa, conferida sob a trava do comando. Dois administradores que se desativam ao mesmo tempo não ficam os dois inativos: o segundo recebe `403 Authorization.ResourceDenied`.

            A resposta traz o estado da conta e o instante a partir do qual os tokens são aceitos (`tokensValidAfter`).
            """)
        .WithActionName("Alterar acesso de usuário")
        .Produces<UpdateUserAccessResponse>()
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status409Conflict)
        .RequireAuthorization(Policies.Administration);
}
