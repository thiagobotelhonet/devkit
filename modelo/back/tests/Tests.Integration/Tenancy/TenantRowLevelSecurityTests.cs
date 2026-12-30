using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Shared;
using Npgsql;
using Shared.Data.Interceptors;
using Shared.Data.Migrations;
using Shared.Data.Tenancy;
using Shared.Kernel.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// RLS como segunda barreira (ADR-016, item 5). O host de teste é superusuário e ignora a RLS, então
/// estes testes usam um papel sem privilégio, concedido como o do runtime, e conectam com ele (<c>-c role=</c>).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantRowLevelSecurityTests(ApiFactory factory) : IAsyncLifetime
{
    private const string Role = "tenancy_rls_probe";

    public async Task InitializeAsync()
    {
        await using var connection = new NpgsqlConnection(factory.ConnectionString);
        await connection.OpenAsync();
        await using var create = new NpgsqlCommand(
            $"DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{Role}') THEN CREATE ROLE {Role} NOLOGIN; END IF; END $$", connection);
        await create.ExecuteNonQueryAsync();
        await factory.WithServiceAsync(async sp =>
        {
            await RuntimeDatabasePrivileges.GrantAsync(sp, sp.GetRequiredService<ModuleDbContextRegistry>(), Role, default);
            return true;
        });
    }

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Tenancy_RlsBlocksOtherCompanyRowsWithoutEfFilter()
    {
        var (tenants, _) = await RecordsInBothTenantsAsync();

        var visible = await factory.WithServiceAsync(async sp =>
        {
            await using var db = RuntimeContext(sp);
            using (TenantContext.Use(tenants.Bravo, TenantOrigin.Request))
            {
                return await db.Records.IgnoreQueryFilters().Select(r => r.TenantId).Distinct().ToListAsync();
            }
        });

        visible.ShouldBe([tenants.Bravo]);
    }

    /// <summary>As duas barreiras juntas, como em produção: o filtro do EF ligado e a RLS do papel de runtime.</summary>
    [Fact]
    public async Task Ef_filter_and_rls_together_show_only_the_tenant_rows()
    {
        var (tenants, _) = await RecordsInBothTenantsAsync();

        var visible = await factory.WithServiceAsync(async sp =>
        {
            await using var db = RuntimeContext(sp);
            using (TenantContext.Use(tenants.Bravo, TenantOrigin.Request))
            {
                return await db.Records.Select(r => new { r.TenantId, r.Name }).ToListAsync();
            }
        });

        visible.ShouldNotBeEmpty();
        visible.ShouldAllBe(r => r.TenantId == tenants.Bravo);
        visible.ShouldNotContain(r => r.Name == "Pedido 1042");
    }

    [Fact]
    public async Task Without_tenant_no_tenant_row_is_read_and_writing_is_refused()
    {
        await RecordsInBothTenantsAsync();

        await using var connection = await RuntimeConnectionAsync();
        await using var count = new NpgsqlCommand("SELECT count(*) FROM \"TenancyProbe\".\"ProbeRecords\"", connection);
        ((long)(await count.ExecuteScalarAsync())!).ShouldBe(0);

        await using var insert = new NpgsqlCommand("""
            INSERT INTO "TenancyProbe"."ProbeRecords" ("Id", "TenantId", "Name", "CreatedAt", "CreatedBy", "IsActive")
            VALUES (gen_random_uuid(), gen_random_uuid(), 'sem contexto', now(), 'teste', true)
            """, connection);
        var error = await Should.ThrowAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        error.SqlState.ShouldBe(PostgresErrorCodes.InsufficientPrivilege);
    }

    [Fact]
    public async Task Writing_into_another_tenant_is_refused_by_the_policy()
    {
        var (tenants, _) = await RecordsInBothTenantsAsync();

        await using var connection = await RuntimeConnectionAsync(tenants.Bravo);
        await using var insert = new NpgsqlCommand($"""
            INSERT INTO "TenancyProbe"."ProbeRecords" ("Id", "TenantId", "Name", "CreatedAt", "CreatedBy", "IsActive")
            VALUES (gen_random_uuid(), '{tenants.Alpha}', 'no outro tenant', now(), 'teste', true)
            """, connection);

        var error = await Should.ThrowAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        error.SqlState.ShouldBe(PostgresErrorCodes.InsufficientPrivilege);
    }

    [Fact]
    public async Task Every_tenant_table_has_the_isolation_policy()
    {
        var tables = await factory.WithServiceAsync(sp => Task.FromResult(sp.GetRequiredService<ModuleDbContextRegistry>().Contexts
            .SelectMany(registered =>
            {
                using var scope = sp.CreateScope();
                var db = (DbContext)scope.ServiceProvider.GetRequiredService(registered.ContextType);
                return db.Model.GetEntityTypes()
                    .Where(e => e.GetTenancyClassification() == TenancyClassification.Tenant)
                    .Select(e => (Schema: e.GetSchema() ?? registered.Schema, Table: e.GetTableName()!));
            })
            .Distinct()
            .ToList()));
        tables.ShouldNotBeEmpty("o módulo de teste tem dado de tenant");

        await using var connection = new NpgsqlConnection(factory.ConnectionString);
        await connection.OpenAsync();
        foreach (var (schema, table) in tables)
        {
            await using var query = new NpgsqlCommand("""
                SELECT c.relrowsecurity, count(p.policyname)
                FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                LEFT JOIN pg_policies p ON p.schemaname = n.nspname AND p.tablename = c.relname AND p.policyname = 'tenant_isolation'
                WHERE n.nspname = @schema AND c.relname = @table
                GROUP BY c.relrowsecurity
                """, connection);
            query.Parameters.AddWithValue("schema", schema);
            query.Parameters.AddWithValue("table", table);
            await using var reader = await query.ExecuteReaderAsync();
            (await reader.ReadAsync()).ShouldBeTrue($"{schema}.{table} existe");
            reader.GetBoolean(0).ShouldBeTrue($"{schema}.{table} com RLS ligada");
            reader.GetInt64(1).ShouldBe(1, $"{schema}.{table} com a política tenant_isolation");
        }
    }

    private async Task<(TenancyScenario.Tenants Tenants, Guid AlphaRecord)> RecordsInBothTenantsAsync()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        using var alpha = await ana.Client.CreateRecordAsync(tenants.Alpha, "Pedido 1042");
        alpha.StatusCode.ShouldBe(HttpStatusCode.Created, await alpha.Content.ReadAsStringAsync());
        using var bravo = await ana.Client.CreateRecordAsync(tenants.Bravo, "Pedido 77");
        bravo.StatusCode.ShouldBe(HttpStatusCode.Created, await bravo.Content.ReadAsStringAsync());
        return (tenants, (await alpha.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid());
    }

    private string RuntimeConnectionString => new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Options = $"-c role={Role}" }.ConnectionString;

    /// <summary>Contexto do módulo de teste conectado com o papel sem privilégio e o interceptor de tenant do host.</summary>
    private TenancyProbeDbContext RuntimeContext(IServiceProvider sp) => new(new DbContextOptionsBuilder<TenancyProbeDbContext>()
        .UseNpgsql(RuntimeConnectionString)
        .AddInterceptors(sp.GetRequiredService<TenantConnectionInterceptor>())
        .Options);

    private async Task<NpgsqlConnection> RuntimeConnectionAsync(Guid? tenant = null)
    {
        var connection = new NpgsqlConnection(RuntimeConnectionString);
        await connection.OpenAsync();
        await using var set = new NpgsqlCommand("SELECT set_config('app.tenant_id', @tenant, false)", connection);
        set.Parameters.AddWithValue("tenant", tenant?.ToString() ?? "");
        await set.ExecuteScalarAsync();
        return connection;
    }
}
