using Npgsql;
using Shared.WebHost.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// Fora de desenvolvimento, a API não sobe com um papel de banco que ignore a RLS: superusuário, com
/// <c>BYPASSRLS</c> ou dono de tabela com RLS (ADR-016, item 5).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class DatabaseRoleCheckTests(ApiFactory factory)
{
    [Fact]
    public async Task Superuser_is_refused() =>
        (await Should.ThrowAsync<InvalidOperationException>(() =>
            DatabaseRoleCheck.EnsureRuntimeRoleAsync(factory.ConnectionString, CancellationToken.None)))
        .Message.ShouldContain("superusuário");

    [Fact]
    public async Task Role_with_bypassrls_is_refused()
    {
        var role = await RoleAsync("role_check_bypass", "BYPASSRLS");

        (await Should.ThrowAsync<InvalidOperationException>(() =>
            DatabaseRoleCheck.EnsureRuntimeRoleAsync(As(role), CancellationToken.None)))
            .Message.ShouldContain("BYPASSRLS");
    }

    [Fact]
    public async Task Owner_of_a_table_with_row_level_security_is_refused()
    {
        var role = await RoleAsync("role_check_owner", "NOBYPASSRLS");
        await ExecuteAsync($"""
            CREATE SCHEMA IF NOT EXISTS role_check;
            CREATE TABLE IF NOT EXISTS role_check.owned (id int);
            ALTER TABLE role_check.owned ENABLE ROW LEVEL SECURITY;
            ALTER TABLE role_check.owned OWNER TO {role};
            """);

        (await Should.ThrowAsync<InvalidOperationException>(() =>
            DatabaseRoleCheck.EnsureRuntimeRoleAsync(As(role), CancellationToken.None)))
            .Message.ShouldContain("dono");
    }

    /// <summary>Membro do dono pode <c>SET ROLE</c> para ele e desligar a RLS: vale como dono.</summary>
    [Fact]
    public async Task Member_of_the_owner_of_a_table_with_row_level_security_is_refused()
    {
        var owner = await RoleAsync("role_check_member_owner", "NOBYPASSRLS");
        var member = await RoleAsync("role_check_member", "NOBYPASSRLS");
        await ExecuteAsync($"""
            CREATE SCHEMA IF NOT EXISTS role_check;
            CREATE TABLE IF NOT EXISTS role_check.owned_by_group (id int);
            ALTER TABLE role_check.owned_by_group ENABLE ROW LEVEL SECURITY;
            ALTER TABLE role_check.owned_by_group OWNER TO {owner};
            GRANT {owner} TO {member};
            """);

        (await Should.ThrowAsync<InvalidOperationException>(() =>
            DatabaseRoleCheck.EnsureRuntimeRoleAsync(As(member), CancellationToken.None)))
            .Message.ShouldContain("dono");
    }

    [Fact]
    public async Task Runtime_role_without_privileges_is_accepted()
    {
        var role = await RoleAsync("role_check_runtime", "NOBYPASSRLS");

        await Should.NotThrowAsync(() => DatabaseRoleCheck.EnsureRuntimeRoleAsync(As(role), CancellationToken.None));
    }

    private string As(string role) =>
        new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Options = $"-c role={role}" }.ConnectionString;

    private async Task<string> RoleAsync(string name, string bypass)
    {
        await ExecuteAsync($"""
            DO $$ BEGIN
              IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{name}') THEN CREATE ROLE {name} NOLOGIN {bypass}; END IF;
            END $$;
            """);
        return name;
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(factory.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }
}
