using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Shared.Data.Migrations;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Reliability;

/// <summary>
/// O migrador chama os <see cref="IReferenceDataSeeder"/> depois das migrações e sob a trava delas; sem migração
/// automática, a subida recusa dados de referência ausentes. Nenhum módulo do Devkit Produto tem dado de referência ainda: o
/// seeder de prova é registrado só neste host e observa o banco no momento em que é chamado.
/// </summary>
public sealed class ReferenceDataSeederTests(ReferenceDataSeederTests.ProbeApiFactory factory) : IClassFixture<ReferenceDataSeederTests.ProbeApiFactory>
{
    private const string Refusal = "Dados de referência desatualizados. Execute o job migrate.";

    [Fact]
    public async Task Migrator_calls_the_seeders_after_the_migrations_holding_the_migration_lock()
    {
        await factory.Services.GetRequiredService<DatabaseMigrationHostedService>().RunAsync(CancellationToken.None);

        factory.Probe.Calls.ShouldBeGreaterThanOrEqualTo(2);
        factory.Probe.InitialMigrationApplied.ShouldBeTrue();
        factory.Probe.MigrationLockHeld.ShouldBeTrue();
    }

    [Fact]
    public async Task Startup_without_automatic_migration_refuses_missing_reference_data()
    {
        var service = StartupWithoutMigration();
        await service.StartAsync(CancellationToken.None);

        factory.Probe.UpToDate = false;
        try
        {
            var error = await Should.ThrowAsync<InvalidOperationException>(() => service.StartAsync(CancellationToken.None));
            error.Message.ShouldBe(Refusal);
        }
        finally
        {
            await factory.Services.GetRequiredService<DatabaseMigrationHostedService>().RunAsync(CancellationToken.None);
        }

        factory.Probe.UpToDate.ShouldBeTrue();
        await service.StartAsync(CancellationToken.None);
    }

    private DatabaseMigrationHostedService StartupWithoutMigration()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Database:MigrateOnStartup"] = "false",
            ["ConnectionStrings:Database"] = factory.ConnectionString,
        }).Build();
        return new DatabaseMigrationHostedService(
            factory.Services.GetRequiredService<IServiceScopeFactory>(),
            factory.Services.GetRequiredService<ModuleDbContextRegistry>(),
            configuration,
            factory.Services.GetRequiredService<IHostEnvironment>(),
            NullLogger<DatabaseMigrationHostedService>.Instance);
    }

    /// <summary>Host com um seeder de teste a mais, que observa o estado do banco no momento em que é chamado.</summary>
    public sealed class ProbeApiFactory : ApiFactory
    {
        public ProbeApiFactory() => OutboxEnabled = false;

        public ProbeState Probe { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureServices(services => services.AddScoped<IReferenceDataSeeder>(_ => new ProbeSeeder(this)));
        }
    }

    public sealed class ProbeState
    {
        public int Calls { get; set; }
        public bool InitialMigrationApplied { get; set; }
        public bool MigrationLockHeld { get; set; }

        /// <summary>O que o seeder responde na subida sem migração; a carga do migrador volta a deixar em dia.</summary>
        public bool UpToDate { get; set; } = true;
    }

    private sealed class ProbeSeeder(ProbeApiFactory factory) : IReferenceDataSeeder
    {
        public async Task SeedAsync(CancellationToken cancellationToken)
        {
            await using var connection = new NpgsqlConnection(factory.ConnectionString);
            await connection.OpenAsync(cancellationToken);
            factory.Probe.Calls++;
            factory.Probe.InitialMigrationApplied = await CountAsync(connection,
                "SELECT count(*) FROM \"Identity\".\"__EFMigrationsHistory\" WHERE \"MigrationId\" LIKE '%\\_InitialOidc'", cancellationToken) == 1;
            // Chave de 64 bits 7_202_410: classid guarda os 32 bits altos (0) e objid os baixos; objsubid 1 marca bigint.
            factory.Probe.MigrationLockHeld = await CountAsync(connection,
                "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted AND classid = 0 AND objid = 7202410 AND objsubid = 1",
                cancellationToken) == 1;
            factory.Probe.UpToDate = true;
        }

        public Task<bool> IsUpToDateAsync(CancellationToken cancellationToken) => Task.FromResult(factory.Probe.UpToDate);

        private static async Task<long> CountAsync(NpgsqlConnection connection, string sql, CancellationToken cancellationToken)
        {
            await using var command = new NpgsqlCommand(sql, connection);
            return (long)(await command.ExecuteScalarAsync(cancellationToken))!;
        }
    }
}
