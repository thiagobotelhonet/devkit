using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Shared.Kernel.Tenancy;

namespace Shared.Data.Interceptors;

/// <summary>
/// Contexto do tenant no PostgreSQL a cada abertura de conexão de qualquer contexto de módulo (ADR-016, item 4), para a
/// RLS valer em comandos, consultas e consumidores de evento. O valor é sobrescrito a cada abertura, então uma conexão
/// reaproveitada do pool nunca carrega o tenant de outra requisição; sem tenant, vai vazio, e a política não casa.
/// </summary>
public sealed class TenantConnectionInterceptor : DbConnectionInterceptor
{
    private const string SetTenant = "SELECT set_config('app.tenant_id', @tenant, false)";

    private static readonly TenantContext Tenant = new();

    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
    {
        using var command = Command(connection);
        command.ExecuteScalar();
    }

    public override async Task ConnectionOpenedAsync(DbConnection connection, ConnectionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        await using var command = Command(connection);
        await command.ExecuteScalarAsync(cancellationToken);
    }

    private static DbCommand Command(DbConnection connection)
    {
        var command = connection.CreateCommand();
        command.CommandText = SetTenant;
        var parameter = command.CreateParameter();
        parameter.ParameterName = "tenant";
        parameter.Value = Tenant.Id?.ToString("D") ?? string.Empty;
        command.Parameters.Add(parameter);
        return command;
    }
}
