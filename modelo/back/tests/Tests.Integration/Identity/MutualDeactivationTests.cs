using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Shared;
using Shared.Http.Endpoints;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Identity;

/// <summary>
/// Sempre resta um administrador ativo: a policy dos comandos administrativos do Identity confere, sob a trava
/// <c>"Identity"</c>, que o ator ainda tem conta local ativa. A autenticação confere a conta só na entrada da requisição;
/// o <see cref="SaveGate"/> segura a primeira alteração já com a trava obtida, depois de a segunda requisição ter passado
/// pela autenticação e entrado na fila.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class MutualDeactivationTests(ApiFactory factory) : IAsyncLifetime
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(15);
    private static readonly long IdentityLock = CommandLocks.IdOf(IdentityDbContext.SchemaName);
    private readonly SaveGate gate = new();
    private WebApplicationFactory<Program>? host;

    private WebApplicationFactory<Program> Host => host ?? throw new InvalidOperationException("Host não iniciado.");

    public Task InitializeAsync()
    {
        host = factory.WithSaveGate(gate);
        return Task.CompletedTask;
    }

    public async Task DisposeAsync()
    {
        gate.Reset();
        if (host is not null) await host.DisposeAsync();
    }

    [Fact]
    public async Task Two_admins_deactivating_each_other_at_the_same_time_leave_one_active()
    {
        var (idA, adminA) = await AdminAsync("mutual-a");
        var (idB, adminB) = await AdminAsync("mutual-b");
        using var a = adminA;
        using var b = adminB;
        gate.Arm();

        var first = adminA.PutAsJsonAsync($"/api/v1/identity/users/{idB}/access", new { isActive = false, revokeTokens = false });
        await gate.Entered.WaitAsync(Timeout);
        var second = adminB.PutAsJsonAsync($"/api/v1/identity/users/{idA}/access", new { isActive = false, revokeTokens = false });
        await SaveGate.WaitForLockWaiterAsync(factory.ConnectionString, IdentityLock);
        gate.Release();

        using var firstResponse = await first.WaitAsync(Timeout);
        using var secondResponse = await second.WaitAsync(Timeout);
        firstResponse.StatusCode.ShouldBe(HttpStatusCode.OK);
        await ShouldBeResourceDeniedAsync(secondResponse);
        (await IsActiveAsync(idA)).ShouldBeTrue();
        (await IsActiveAsync(idB)).ShouldBeFalse();
    }

    [Fact]
    public async Task Actor_deactivated_between_authentication_and_lock_cannot_change_access()
    {
        var (idA, adminA) = await AdminAsync("late-a");
        var (_, adminC) = await AdminAsync("late-c");
        var target = await factory.CreateIdentityAsync("late-target|" + Guid.NewGuid());
        using var a = adminA;
        using var c = adminC;
        gate.Arm();

        var deactivateA = adminC.PutAsJsonAsync($"/api/v1/identity/users/{idA}/access", new { isActive = false, revokeTokens = false });
        await gate.Entered.WaitAsync(Timeout);
        var late = adminA.PutAsJsonAsync($"/api/v1/identity/users/{target}/access", new { isActive = false, revokeTokens = false });
        await SaveGate.WaitForLockWaiterAsync(factory.ConnectionString, IdentityLock);
        gate.Release();

        using var deactivated = await deactivateA.WaitAsync(Timeout);
        deactivated.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var refused = await late.WaitAsync(Timeout);
        await ShouldBeResourceDeniedAsync(refused);
        (await IsActiveAsync(target)).ShouldBeTrue();
    }

    [Fact]
    public async Task Actor_deactivated_between_authentication_and_lock_cannot_create_accounts()
    {
        var (idA, adminA) = await AdminAsync("create-a");
        var (_, adminC) = await AdminAsync("create-c");
        using var a = adminA;
        using var c = adminC;
        var subject = "never-created|" + Guid.NewGuid();
        gate.Arm();

        var deactivateA = adminC.PutAsJsonAsync($"/api/v1/identity/users/{idA}/access", new { isActive = false, revokeTokens = false });
        await gate.Entered.WaitAsync(Timeout);
        var late = adminA.PostAsJsonAsync("/api/v1/identity/users", new { subject, userName = "Conta negada", userEmail = "negada@example.test" });
        await SaveGate.WaitForLockWaiterAsync(factory.ConnectionString, IdentityLock);
        gate.Release();

        using var deactivated = await deactivateA.WaitAsync(Timeout);
        deactivated.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var refused = await late.WaitAsync(Timeout);
        await ShouldBeResourceDeniedAsync(refused);
        (await factory.WithServiceAsync(sp => sp.GetRequiredService<IdentityDbContext>().Users.IgnoreQueryFilters().AnyAsync(u => u.Subject == subject)))
            .ShouldBeFalse();
    }

    private async Task<(Guid Id, HttpClient Client)> AdminAsync(string prefix)
    {
        var subject = prefix + "|" + Guid.NewGuid();
        var id = await factory.CreateIdentityAsync(subject);
        return (id, Host.ClientFor(subject));
    }

    private Task<bool> IsActiveAsync(Guid id) => factory.WithServiceAsync(async sp =>
        (await sp.GetRequiredService<IdentityDbContext>().Users.IgnoreQueryFilters().AsNoTracking().SingleAsync(u => u.Id == id)).IsActive);

    private static async Task ShouldBeResourceDeniedAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("Authorization.ResourceDenied");
    }
}
