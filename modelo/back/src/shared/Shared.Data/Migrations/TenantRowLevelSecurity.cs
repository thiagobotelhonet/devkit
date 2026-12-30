using Microsoft.EntityFrameworkCore.Migrations;

namespace Shared.Data.Migrations;

/// <summary>
/// RLS como segunda barreira do dado de tenant (ADR-016, item 5): uma política para leitura e escrita, comparando a
/// coluna <c>TenantId</c> com o <c>app.tenant_id</c> da conexão. Contexto vazio vira <c>NULL</c>, a comparação nunca é
/// verdadeira, e nenhuma linha é lida nem gravada. Sem <c>FORCE</c>: o runtime não é dono das tabelas e não tem
/// <c>BYPASSRLS</c>, o que a verificação de papel confere fora de desenvolvimento.
/// </summary>
public static class TenantRowLevelSecurity
{
    public const string PolicyName = "tenant_isolation";

    private const string Predicate = "\"TenantId\" = NULLIF(current_setting('app.tenant_id', true), '')::uuid";

    public static void EnableTenantRowLevelSecurity(this MigrationBuilder migrationBuilder, string schema, string table)
    {
        var target = $"\"{schema}\".\"{table}\"";
        migrationBuilder.Sql($"ALTER TABLE {target} ENABLE ROW LEVEL SECURITY;");
        migrationBuilder.Sql($"CREATE POLICY {PolicyName} ON {target} FOR ALL USING ({Predicate}) WITH CHECK ({Predicate});");
    }

    public static void DisableTenantRowLevelSecurity(this MigrationBuilder migrationBuilder, string schema, string table)
    {
        var target = $"\"{schema}\".\"{table}\"";
        migrationBuilder.Sql($"DROP POLICY IF EXISTS {PolicyName} ON {target};");
        migrationBuilder.Sql($"ALTER TABLE {target} DISABLE ROW LEVEL SECURITY;");
    }
}
