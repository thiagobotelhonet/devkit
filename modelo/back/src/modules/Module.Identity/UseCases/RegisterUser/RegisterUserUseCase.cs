using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Kernel.Results;
using Shared.Kernel.Text;
using Shared.Http.Validation;
using Module.Identity.Shared;
using Microsoft.Extensions.Options;
using Module.Identity.Domain;
using Shared.WebHost.Security;
using Shared.Contracts.Audit;
namespace Module.Identity.UseCases.RegisterUser;
public sealed record RegisterUserRequest(string Subject, string UserName, string UserEmail);
public sealed record RegisterUserResponse(Guid Id, string Subject);
public sealed class RegisterUserValidator : AbstractValidator<RegisterUserRequest>
{
    public RegisterUserValidator()
    {
        RuleFor(x => x.Subject).NotEmpty().WithMessage(ValidationMessages.Required)
            .MaximumCharacters(255).WithMessage(ValidationMessages.MaximumLength)
            .Must(x => x is not null && x == x.Trim()).WithMessage("Retire os espaços do começo e do fim.")
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);
        RuleFor(x => x.UserName).NotEmpty().WithMessage("Informe o nome.")
            .MaximumCharacters(200).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);
        RuleFor(x => x.UserEmail).NotEmpty().WithMessage("Informe o e-mail.")
            .EmailAddress().WithMessage(ValidationMessages.EmailInvalid)
            .MaximumCharacters(254).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);
    }

    // Nulo fica com o NotEmpty, que já recusa.
    private static bool Storable(string? text) => text is null || TextCleaning.IsStorable(text);
}
[Command]
internal sealed class RegisterUserUseCase(IdentityDbContext db, IOptions<OidcOptions> oidc, IAuditActionScope auditActions)
    : IUseCase<RegisterUserRequest, RegisterUserResponse>
{
    public async Task<Result<RegisterUserResponse>> HandleAsync(RegisterUserRequest request, CancellationToken ct)
    {
        var issuer = oidc.Value.Authority;
        if (await db.Users.IgnoreQueryFilters().AnyAsync(x => x.Issuer == issuer && x.Subject == request.Subject, ct))
            return Error.Conflict("Identity.AlreadyLinked", "Identidade já vinculada.") with { Field = "subject" };
        using var auditAction = auditActions.Declare(new AuditAction(IdentityAuditActions.UserRegistered));
        var user = User.Create(issuer, request.Subject, request.UserName, request.UserEmail);
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        return new RegisterUserResponse(user.Id, user.Subject);
    }
}
/// <summary>
/// Somente administrador com conta local ativa provisiona vínculo externo. A policy roda sob a trava do comando: quem
/// foi desativado por outro administrador entre a autenticação e a trava é recusado.
/// </summary>
internal sealed class RegisterUserAccessPolicy(ActiveAdministrator administrator) : IAccessPolicy<RegisterUserRequest>
{
    public Task<bool> CanExecuteAsync(RegisterUserRequest request, CancellationToken ct) =>
        administrator.IsActorAsync("Identity.RegisterUser.Access", ct);
}
internal sealed class RegisterUserEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapPost("/users", async (RegisterUserRequest request, IUseCase<RegisterUserRequest, RegisterUserResponse> useCase, CancellationToken ct) =>
            (await useCase.HandleAsync(request, ct)).ToCreatedResult(x => $"/api/v1/identity/users/{x.Id}"))
        .WithName("RegisterUser").WithSummary("Provisiona vínculo local com subject existente no provedor")
        .WithActionName("Vincular usuário")
        .Produces<RegisterUserResponse>(StatusCodes.Status201Created)
        .ProducesProblem(StatusCodes.Status409Conflict)
        .WithValidation<RegisterUserRequest>().RequireAuthorization(Policies.Administration);
}
