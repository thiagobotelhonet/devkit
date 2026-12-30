using Microsoft.EntityFrameworkCore;
using Module.Identity.Shared;
using Module.Identity.UseCases.GetCurrentUser;
using Module.Identity.UseCases.ListUsers;
using Module.Identity.UseCases.RegisterUser;
using Module.Identity.UseCases.UpdateUserAccess;
using Shouldly;
using Tests.Unit.Support;

namespace Tests.Unit.Identity;

public sealed class AccessPolicyTests
{
    [Theory]
    [InlineData("anonymous", false)]
    [InlineData("user", true)]
    [InlineData("administrator", true)]
    public async Task Current_user_reads_only_the_own_profile(string profile, bool allowed)
    {
        var user = TestUsers.For(profile);
        var policy = new GetCurrentUserAccessPolicy(user);

        (await policy.CanExecuteAsync(new GetCurrentUserRequest(TestUsers.Id), CancellationToken.None)).ShouldBe(allowed);
        (await policy.CanExecuteAsync(new GetCurrentUserRequest(Guid.NewGuid()), CancellationToken.None)).ShouldBeFalse();
    }

    [Theory]
    [InlineData("anonymous", false)]
    [InlineData("user", false)]
    [InlineData("administrator", true)]
    public async Task Only_administrator_lists_identity_bindings(string profile, bool allowed) =>
        (await new ListUsersAccessPolicy(TestUsers.For(profile)).CanExecuteAsync(new ListUsersRequest(), CancellationToken.None)).ShouldBe(allowed);

    // O caso permitido também exige a conta local ativa, conferida sob a trava do comando, e fica nos testes de
    // integração (Tests.Integration/Identity/MutualDeactivationTests). Aqui só a recusa por perfil ou por falta de vínculo
    // local, decidida antes de qualquer leitura: o contexto aponta para um host inalcançável e nunca abre conexão.
    [Theory]
    [InlineData("anonymous")]
    [InlineData("user")]
    [InlineData("unbound")]
    public async Task Without_administrator_role_writes_are_refused_before_reading_the_database(string profile)
    {
        var user = TestUsers.For(profile);
        await using var db = new IdentityDbContext(new DbContextOptionsBuilder<IdentityDbContext>()
            .UseNpgsql("Host=unreachable.invalid;Database=none").Options);
        var administrator = new ActiveAdministrator(db, user);
        var ct = CancellationToken.None;

        (await new RegisterUserAccessPolicy(administrator).CanExecuteAsync(new RegisterUserRequest("subject", "name", "user@example.test"), ct)).ShouldBeFalse();
        (await new UpdateUserAccessAccessPolicy(administrator).CanExecuteAsync(new UpdateUserAccessRequest(Guid.NewGuid(), false, true), ct)).ShouldBeFalse();
    }
}
