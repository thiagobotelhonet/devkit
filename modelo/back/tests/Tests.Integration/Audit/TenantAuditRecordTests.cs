using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Audit.Shared;
using Npgsql;
using Shared.Contracts.Audit;
using Shared.Contracts.Integration;
using Shared.Data.Migrations;
using Shared.Kernel.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Audit;

/// <summary>
/// Trilha de dado de tenant (ADR-016, item 8): o evento com <c>TenantId</c> grava em
/// <c>Audit.TenantAuditRecords</c> e não em <c>Audit.AuditRecords</c>; o evento sem <c>TenantId</c>, inclusive o que já
/// estava na Outbox antes do campo existir, continua na trilha da plataforma; o outro tenant não lê o registro, nem
/// sem o filtro do EF (RLS, com um papel sem privilégio, como o runtime); a reentrega não duplica; e o runtime só tem
/// <c>SELECT</c> e <c>INSERT</c> na tabela, como na trilha da plataforma.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantAuditRecordTests(ApiFactory factory) : IAsyncLifetime
{
    private const string Role = "tenant_audit_rls_probe";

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
    public async Task Event_with_tenant_goes_to_the_tenant_trail_and_not_to_the_platform_trail()
    {
        var alpha = Guid.CreateVersion7();
        var changed = Event(alpha);

        await HandleAsync(alpha, changed);

        var stored = await TenantRecordsAsync(alpha, changed.Id);
        var record = stored.ShouldHaveSingleItem();
        record.TenantId.ShouldBe(alpha);
        record.Module.ShouldBe("TenantAuditTest");
        (await PlatformRecordCountAsync(changed.Id)).ShouldBe(0);
    }

    [Fact]
    public async Task Redelivery_does_not_duplicate_the_tenant_record()
    {
        var alpha = Guid.CreateVersion7();
        var changed = Event(alpha);

        await HandleAsync(alpha, changed);
        await HandleAsync(alpha, changed);

        (await TenantRecordsAsync(alpha, changed.Id)).Count.ShouldBe(1);
    }

    [Fact]
    public async Task Event_without_tenant_stays_in_the_platform_trail()
    {
        var changed = Event(tenant: null);

        await factory.WithServiceAsync(async sp =>
        {
            foreach (var handler in sp.GetServices<IIntegrationEventHandler<EntityChanged>>())
                await handler.HandleAsync(changed, default);
            return true;
        });

        (await PlatformRecordCountAsync(changed.Id)).ShouldBe(1);
    }

    [Fact]
    public async Task Other_tenant_does_not_read_the_record_even_without_the_ef_filter()
    {
        var alpha = Guid.CreateVersion7();
        var bravo = Guid.CreateVersion7();
        var changed = Event(alpha);
        await HandleAsync(alpha, changed);

        (await TenantRecordsAsync(bravo, changed.Id)).ShouldBeEmpty();
        (await RuntimeCountAsync(bravo, changed.Id)).ShouldBe(0);
        (await RuntimeCountAsync(tenant: null, changed.Id)).ShouldBe(0);
        (await RuntimeCountAsync(alpha, changed.Id)).ShouldBe(1);
    }

    [Fact]
    public async Task Runtime_cannot_write_a_record_into_another_tenant()
    {
        await using var connection = await RuntimeConnectionAsync(Guid.CreateVersion7());
        await using var insert = new NpgsqlCommand($"""
            INSERT INTO "Audit"."TenantAuditRecords" ("Id","TenantId","Module","EntityName","EntityId","Operation","OccurredOn","RecordedAt")
            VALUES (gen_random_uuid(), '{Guid.CreateVersion7()}', 'X', 'Y', 'Id=1', 'Insert', now(), now())
            """, connection);

        var error = await Should.ThrowAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        error.SqlState.ShouldBe(PostgresErrorCodes.InsufficientPrivilege);
    }

    [Fact]
    public async Task Runtime_has_only_select_and_insert_on_the_tenant_trail()
    {
        await using var connection = new NpgsqlConnection(factory.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand("""
            SELECT privilege_type FROM information_schema.role_table_grants
            WHERE table_schema = 'Audit' AND table_name = 'TenantAuditRecords' AND grantee = @role
            ORDER BY privilege_type
            """, connection);
        command.Parameters.AddWithValue("role", Role);
        var privileges = new List<string>();
        await using (var reader = await command.ExecuteReaderAsync())
            while (await reader.ReadAsync()) privileges.Add(reader.GetString(0));

        privileges.ShouldBe(["INSERT", "SELECT"]);
    }

    private static EntityChanged Event(Guid? tenant) => new(
        "TenantAuditTest", "Thing", "Id=" + Guid.CreateVersion7(), AuditOperations.Update,
        """{"Hours":24}""", """{"Hours":48}""", null, "system", null, TenantId: tenant);

    /// <summary>Entrega como o processador da Outbox faz: dentro do tenant do envelope.</summary>
    private async Task HandleAsync(Guid tenant, EntityChanged changed) => await factory.WithServiceAsync(async sp =>
    {
        using var _ = TenantContext.Use(tenant, TenantOrigin.System);
        foreach (var handler in sp.GetServices<IIntegrationEventHandler<EntityChanged>>())
            await handler.HandleAsync(changed, default);
        return true;
    });

    private Task<List<Module.Audit.Domain.TenantAuditRecord>> TenantRecordsAsync(Guid tenant, Guid eventId) =>
        factory.WithServiceAsync(async sp =>
        {
            using var _ = TenantContext.Use(tenant, TenantOrigin.System);
            return await sp.GetRequiredService<AuditDbContext>().TenantAuditRecords.AsNoTracking()
                .Where(r => r.Id == eventId).ToListAsync();
        });

    private Task<int> PlatformRecordCountAsync(Guid eventId) => factory.WithServiceAsync(sp =>
        sp.GetRequiredService<AuditDbContext>().AuditRecords.CountAsync(r => r.Id == eventId));

    private async Task<long> RuntimeCountAsync(Guid? tenant, Guid eventId)
    {
        await using var connection = await RuntimeConnectionAsync(tenant);
        await using var count = new NpgsqlCommand("SELECT count(*) FROM \"Audit\".\"TenantAuditRecords\" WHERE \"Id\" = @id", connection);
        count.Parameters.AddWithValue("id", eventId);
        return (long)(await count.ExecuteScalarAsync())!;
    }

    private async Task<NpgsqlConnection> RuntimeConnectionAsync(Guid? tenant)
    {
        var connection = new NpgsqlConnection(new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Options = $"-c role={Role}" }.ConnectionString);
        await connection.OpenAsync();
        await using var set = new NpgsqlCommand("SELECT set_config('app.tenant_id', @tenant, false)", connection);
        set.Parameters.AddWithValue("tenant", tenant?.ToString() ?? "");
        await set.ExecuteScalarAsync();
        return connection;
    }
}
