using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Shared;
using Module.TenancyProbe.UseCases.CreateProbeRecord;
using Npgsql;
using Shared.Http.Endpoints;
using Shared.Kernel.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// A resolução do tenant é barreira de entrada, não prova sob concorrência: o comando reconfere o vínculo depois de
/// obter a trava (ADR-016, item 2).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantRecheckUnderLockTests(ApiFactory factory)
{
    [Fact]
    public async Task Command_that_finds_the_membership_ended_after_the_entry_is_refused_and_writes_nothing()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        var name = "Pedido " + Guid.NewGuid().ToString("N")[..8];

        // A trava do comando fica com o teste: a requisição passa pela entrada e espera nela.
        await using var holder = new NpgsqlConnection(factory.ConnectionString);
        await holder.OpenAsync();
        var lockId = CommandLocks.IdOf($"tenancy-probe:{tenants.Alpha:D}");
        await using (var take = new NpgsqlCommand($"SELECT pg_advisory_lock({lockId})", holder)) await take.ExecuteNonQueryAsync();

        var request = ana.Client.CreateRecordAsync(tenants.Alpha, name);
        await WaitForLockWaiterAsync(holder);

        factory.Revoke(ana, tenants.Alpha);
        await using (var release = new NpgsqlCommand($"SELECT pg_advisory_unlock({lockId})", holder)) await release.ExecuteNonQueryAsync();

        using var response = await request;

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await response.Content.ReadAsStringAsync());
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("Authorization.ResourceDenied");
        var written = await factory.WithServiceAsync(sp => sp.GetRequiredService<TenancyProbeDbContext>().Records
            .IgnoreQueryFilters().CountAsync(r => r.Name == name));
        written.ShouldBe(0);
    }

    [Fact]
    public async Task Command_run_by_the_application_inside_a_tenant_is_not_rechecked()
    {
        var tenant = Guid.CreateVersion7();
        var name = "Eco " + Guid.NewGuid().ToString("N")[..8];

        var result = await factory.WithServiceAsync(async sp =>
        {
            using var _ = TenantContext.Use(tenant, TenantOrigin.System);
            var useCase = sp.GetRequiredService<IUseCase<CreateProbeRecordRequest, ProbeRecordResponse>>();
            return await useCase.HandleAsync(new CreateProbeRecordRequest(name), CancellationToken.None);
        });

        result.IsSuccess.ShouldBeTrue(result.IsFailure ? result.Error.Code : null);
    }

    private static async Task WaitForLockWaiterAsync(NpgsqlConnection connection)
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        while (true)
        {
            await using var query = new NpgsqlCommand("SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted", connection);
            if ((long)(await query.ExecuteScalarAsync(deadline.Token))! > 0) return;
            await Task.Delay(50, deadline.Token);
        }
    }
}
