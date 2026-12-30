using Npgsql;

namespace Shared.Data.Migrations;

/// <summary>
/// Recusa migrar um banco que já tem histórico de migrações EF em schema não registrado por nenhum módulo, para que
/// um banco de outro sistema não seja tratado como vazio. A API usa um banco dedicado; histórico desconhecido exige
/// revisão explícita. A conexão deve estar aberta e o migrador deve manter o advisory lock durante a verificação.
/// </summary>
public static class MigrationBaselineGuard
{
    public static async Task ValidateAsync(NpgsqlConnection connection, ModuleDbContextRegistry registry, CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand("""
            SELECT DISTINCT n.nspname
            FROM pg_catalog.pg_class AS c
            JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
            WHERE c.relname = '__EFMigrationsHistory'
              AND c.relkind IN ('r', 'p')
              AND NOT (n.nspname = ANY(@schemas))
            ORDER BY n.nspname
            """, connection);
        command.Parameters.AddWithValue("schemas", registry.Contexts.Select(context => context.Schema).ToArray());
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        if (await reader.ReadAsync(cancellationToken))
        {
            throw new InvalidOperationException(
                "Banco incompatível: existe histórico de migrações em schema não registrado. " +
                "Utilize um banco novo ou execute um plano explícito de migração de dados; nenhum schema foi alterado pelo migrador.");
        }
    }
}
