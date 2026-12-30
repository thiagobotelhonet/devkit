using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Npgsql;
using Shared.Data;

namespace Shared.WebHost.Tenancy;

/// <summary>
/// A RLS só protege se o papel de runtime não puder ignorá-la (ADR-016, item 5). Por isso
/// a API confere o próprio papel ao subir, fora de desenvolvimento: superusuário, papel com
/// <c>BYPASSRLS</c> ou dono de tabela com RLS impedem a subida. Membro do papel dono conta como
/// dono: pode <c>SET ROLE</c> para ele e desligar a RLS.
/// </summary>
public static class DatabaseRoleCheck
{
    private const string Query = """
        SELECT r.rolsuper, r.rolbypassrls,
               (SELECT count(*) FROM pg_class c WHERE c.relrowsecurity AND pg_has_role(r.oid, c.relowner, 'MEMBER'))
        FROM pg_roles r
        WHERE r.rolname = current_user
        """;

    /// <exception cref="InvalidOperationException">O papel da conexão ignora a RLS.</exception>
    public static async Task EnsureRuntimeRoleAsync(string connectionString, CancellationToken ct)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(ct);
        await using var command = new NpgsqlCommand(Query, connection);
        await using var reader = await command.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct))
            throw new InvalidOperationException("Papel de banco do runtime não encontrado.");

        if (reader.GetBoolean(0))
            throw new InvalidOperationException("O papel de banco do runtime é superusuário e ignora a RLS.");
        if (reader.GetBoolean(1))
            throw new InvalidOperationException("O papel de banco do runtime tem BYPASSRLS e ignora a RLS.");
        if (reader.GetInt64(2) > 0)
            throw new InvalidOperationException("O papel de banco do runtime é dono de tabela com RLS e pode desligá-la.");
    }
}

/// <summary>Roda a conferência na subida da API em execução; os comandos de operação (migrate) usam outro papel.</summary>
internal sealed class DatabaseRoleCheckHostedService(IConfiguration configuration, IHostEnvironment environment) : IHostedService
{
    public Task StartAsync(CancellationToken cancellationToken) =>
        environment.IsDevelopment() || !string.IsNullOrEmpty(configuration["Host:Command"])
            ? Task.CompletedTask
            : DatabaseRoleCheck.EnsureRuntimeRoleAsync(
                configuration.GetConnectionString(DataServiceCollectionExtensions.ConnectionStringName) ?? "", cancellationToken);

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
