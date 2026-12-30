using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Shared;
using Npgsql;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Identity;

/// <summary>
/// O bootstrap de identidade é rotina de operação, fora de caso de uso, e escreve contas locais: precisa ficar na mesma
/// fila de <c>RegisterUser</c> e <c>UpdateUserAccess</c>, cuja chave é o nome do módulo (<c>"Identity"</c>), e desistir
/// da trava no <c>lock_timeout</c> dos comandos em vez de esperar sem limite.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class BootstrapLockTests(ApiFactory factory)
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(15);
    private static readonly long IdentityLock = CommandLocks.IdOf(IdentityDbContext.SchemaName);

    [Fact]
    public async Task Bootstrap_waits_in_line_behind_a_command_of_the_module()
    {
        var gate = new SaveGate();
        await using var host = factory.WithSaveGate(gate);
        using var admin = host.ClientFor(TestIdentityProvider.DefaultSubject);
        try
        {
            gate.Arm();
            var register = admin.PostAsJsonAsync("/api/v1/identity/users",
                new { subject = "bootstrap-queue|" + Guid.NewGuid(), userName = "Conta na frente", userEmail = "frente@example.test" });
            await gate.Entered.WaitAsync(Timeout);

            var bootstrap = Task.Run(() => ProvisionAsync(host.Services));
            await SaveGate.WaitForLockWaiterAsync(factory.ConnectionString, IdentityLock);
            bootstrap.IsCompleted.ShouldBeFalse();
            gate.Release();

            using var registered = await register.WaitAsync(Timeout);
            registered.StatusCode.ShouldBe(HttpStatusCode.Created);
            // A instalação já tem contas: na vez dele, o bootstrap recusa, como sempre recusou.
            await Should.ThrowAsync<InvalidOperationException>(bootstrap.WaitAsync(Timeout));
        }
        finally { gate.Reset(); }
    }

    [Fact]
    public async Task Bootstrap_gives_up_when_the_lock_is_not_granted_within_the_lock_timeout()
    {
        await using var host = factory.WithWebHostBuilder(b => b.UseSetting("Transactions:LockTimeoutSeconds", "1").UseSetting("Outbox:Enabled", "false"));
        await using var holder = new NpgsqlConnection(factory.ConnectionString);
        await holder.OpenAsync();
        await using var transaction = await holder.BeginTransactionAsync();
        await using (var hold = new NpgsqlCommand($"SELECT pg_advisory_xact_lock({IdentityLock})", holder, transaction))
            await hold.ExecuteNonQueryAsync();

        var error = await Should.ThrowAsync<PostgresException>(ProvisionAsync(host.Services).WaitAsync(Timeout));

        error.SqlState.ShouldBe(PostgresErrorCodes.LockNotAvailable);
    }

    private static async Task<Guid> ProvisionAsync(IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IIdentityBootstrapper>()
            .ProvisionFirstAsync("bootstrap|" + Guid.NewGuid(), "Administradora", "admin@example.test", CancellationToken.None);
    }
}
