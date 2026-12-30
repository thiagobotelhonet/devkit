using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Shared.Data.Migrations;

/// <summary>
/// Aplica as migrações de todos os módulos e, em seguida, os dados de referência (<see cref="IReferenceDataSeeder"/>),
/// no comando <c>migrate</c> ou na subida em Development (quando <c>Database:MigrateOnStartup=true</c>).
/// Usa advisory lock do PostgreSQL para que várias instâncias subindo em paralelo não migrem ao mesmo tempo.
/// Sem migração automática, a subida recusa migração pendente e dados de referência ausentes.
/// </summary>
public sealed class DatabaseMigrationHostedService(
    IServiceScopeFactory scopeFactory,
    ModuleDbContextRegistry registry,
    IConfiguration configuration,
    IHostEnvironment environment,
    ILogger<DatabaseMigrationHostedService> logger) : IHostedService
{
    private const long LockKey = 7_202_410; // advisory lock do migrador; mantenha o valor: migradores com chaves diferentes não se excluem

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        if (!configuration.GetValue("Database:MigrateOnStartup", false))
        {
            logger.LogInformation("Migração automática desabilitada (Database:MigrateOnStartup=false)");
            foreach (var (contextType, schema) in registry.Contexts)
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var db = (DbContext)scope.ServiceProvider.GetRequiredService(contextType);
                if ((await db.Database.GetPendingMigrationsAsync(cancellationToken)).Any())
                    throw new InvalidOperationException($"Schema {schema} desatualizado. Execute o job migrate.");
            }
            await ForEachSeederAsync(async seeder =>
            {
                if (!await seeder.IsUpToDateAsync(cancellationToken))
                    throw new InvalidOperationException("Dados de referência desatualizados. Execute o job migrate.");
            });
            return;
        }

        if (!environment.IsDevelopment())
            throw new InvalidOperationException("Migração automática proibida fora de Development. Execute o comando migrate com identidade DDL separada.");
        await RunAsync(cancellationToken);
    }

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        var connectionString = configuration.GetConnectionString(DataServiceCollectionExtensions.ConnectionStringName) ?? throw new InvalidOperationException("ConnectionStrings:Database não configurada");
        await using var lockConnection = new NpgsqlConnection(connectionString);
        await lockConnection.OpenAsync(cancellationToken);
        await using (var cmd = new NpgsqlCommand("SELECT pg_advisory_lock(@key)", lockConnection))
        {
            cmd.Parameters.AddWithValue("key", LockKey);
            await cmd.ExecuteNonQueryAsync(cancellationToken);
        }

        try
        {
            await MigrationBaselineGuard.ValidateAsync(lockConnection, registry, cancellationToken);
            foreach (var (contextType, schema) in registry.Contexts)
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var db = (DbContext)scope.ServiceProvider.GetRequiredService(contextType);
                var pendingItems = (await db.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
                if (pendingItems.Count == 0)
                {
                    logger.LogInformation("Schema {Schema}: nenhuma migração pendente", schema);
                    continue;
                }

                logger.LogInformation("Schema {Schema}: aplicando {Count} migração(ões): {Migrations}", schema, pendingItems.Count, string.Join(", ", pendingItems));
                await db.Database.MigrateAsync(cancellationToken);
            }

            // Depois de todas as migrações e ainda sob a trava: duas execuções simultâneas não aplicam a mesma carga.
            await ForEachSeederAsync(async seeder =>
            {
                logger.LogInformation("Dados de referência: executando {Seeder}", seeder.GetType().Name);
                await seeder.SeedAsync(cancellationToken);
            });
        }
        finally
        {
            await using var cmd = new NpgsqlCommand("SELECT pg_advisory_unlock(@key)", lockConnection);
            cmd.Parameters.AddWithValue("key", LockKey);
            await cmd.ExecuteNonQueryAsync(CancellationToken.None);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    /// <summary>
    /// Executa cada seeder num escopo próprio, na ordem de registro. O container não resolve um item só de uma
    /// coleção, então cada escopo constrói todos os seeders e usa o do índice: custo aceito, porque são poucos (um por
    /// módulo com dados de referência) e a construção não abre conexão.
    /// </summary>
    private async Task ForEachSeederAsync(Func<IReferenceDataSeeder, Task> action)
    {
        int count;
        await using (var discovery = scopeFactory.CreateAsyncScope())
            count = discovery.ServiceProvider.GetServices<IReferenceDataSeeder>().Count();
        for (var index = 0; index < count; index++)
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            await action(scope.ServiceProvider.GetServices<IReferenceDataSeeder>().ElementAt(index));
        }
    }
}
