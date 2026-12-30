using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Shared;
using Npgsql;
using Shared.Contracts.Identity;
using Shared.Data.Transactions;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Identity;

/// <summary>
/// Commit indeterminado (ADR-003): quando a confirmação falha, o bootstrap confere por conexão nova,
/// sob a mesma trava, se a prova gravada na transação existe, em vez de declarar sucesso ou rollback sem prova. O
/// bootstrap só roda numa instalação sem contas, então cada teste usa um banco próprio, vazio, no contêiner da coleção.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class BootstrapCommitTests(ApiFactory factory) : IAsyncLifetime
{
    private readonly CommitFault fault = new();
    private readonly string database = "bootstrap_" + Guid.NewGuid().ToString("N");
    private WebApplicationFactory<Program>? host;

    public async Task InitializeAsync()
    {
        await ExecuteAsync($"CREATE DATABASE \"{database}\"");
        var isolated = new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Database = database }.ConnectionString;
        host = factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:Database", isolated);
            builder.ConfigureServices(services => services.ConfigureDbContext<IdentityDbContext>(options => options.AddInterceptors(fault)));
        });
        // Sobe o host: a migração na partida cria o schema no banco novo.
        _ = host.CreateClient();
    }

    public async Task DisposeAsync()
    {
        fault.Arm(CommitFault.Mode.None);
        if (host is not null) await host.DisposeAsync();
        await ExecuteAsync($"DROP DATABASE IF EXISTS \"{database}\" WITH (FORCE)");
    }

    [Fact]
    public async Task Commit_confirmed_by_the_server_but_lost_on_the_way_back_is_reported_as_success()
    {
        fault.Arm(CommitFault.Mode.AfterCommit);

        var id = await ProvisionAsync();

        (await AccountsAsync()).ShouldBe(new[] { id });
    }

    [Fact]
    public async Task Commit_that_did_not_reach_the_server_propagates_the_failure_and_writes_nothing()
    {
        fault.Arm(CommitFault.Mode.BeforeCommit);

        await Should.ThrowAsync<TimeoutException>(ProvisionAsync());

        (await AccountsAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Commit_that_cannot_be_verified_is_reported_as_unknown()
    {
        fault.Arm(CommitFault.Mode.AfterCommitAndVerification);

        var error = await Should.ThrowAsync<CommitOutcomeUnknownException>(ProvisionAsync());

        error.InnerException.ShouldBeOfType<TimeoutException>();
        // O servidor confirmou: a verificação falhou, mas a conta existe. Por isso a saída não pode dizer "nada foi gravado".
        (await AccountsAsync()).Count.ShouldBe(1);
    }

    private async Task<Guid> ProvisionAsync()
    {
        await using var scope = host!.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IIdentityBootstrapper>()
            .ProvisionFirstAsync("bootstrap|" + Guid.NewGuid(), "Administradora", "admin@example.test", CancellationToken.None);
    }

    private async Task<List<Guid>> AccountsAsync()
    {
        await using var scope = host!.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IdentityDbContext>().Users.IgnoreQueryFilters().AsNoTracking()
            .Select(u => u.Id).ToListAsync();
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(factory.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }
}
