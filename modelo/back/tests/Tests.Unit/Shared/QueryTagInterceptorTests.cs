using Npgsql;
using Shared.Data.Interceptors;
using Shared.Observability.Telemetry;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// O primeiro <c>migrate</c> de uma base nova: o EF consulta o histórico de migrações de cada módulo antes de criá-lo e
/// trata a tabela ausente sozinho. Essa falha não vai para o log de erro como consulta sem tag; as outras falhas vão.
/// </summary>
public class QueryTagInterceptorTests
{
    private const string HistoryQuery = "SELECT \"MigrationId\", \"ProductVersion\"\nFROM \"Identity\".\"__EFMigrationsHistory\"\nORDER BY \"MigrationId\";";

    private static PostgresException Postgres(string sqlState) => new("falha simulada", "ERROR", "ERROR", sqlState);

    [Fact]
    public void The_missing_history_table_on_a_fresh_database_is_not_a_failure()
    {
        QueryTagInterceptor.IsMissingMigrationHistory(HistoryQuery, Postgres(PostgresErrorCodes.UndefinedTable)).ShouldBeTrue();
    }

    [Fact]
    public void Another_failure_on_the_history_table_is_still_a_failure()
    {
        QueryTagInterceptor.IsMissingMigrationHistory(HistoryQuery, Postgres(PostgresErrorCodes.InsufficientPrivilege)).ShouldBeFalse();
        QueryTagInterceptor.IsMissingMigrationHistory(HistoryQuery, new TimeoutException()).ShouldBeFalse();
    }

    /// <summary>
    /// O <c>Shared.Data</c> não referencia o <c>Shared.Observability</c> e escreve o nome do medidor à mão: ele precisa
    /// continuar dentro do curinga da rota única de telemetria.
    /// </summary>
    [Fact]
    public void The_meter_is_inside_the_telemetry_wildcard()
    {
        QueryTagInterceptor.Meter.Name.ShouldBe($"{ModuleTelemetry.Prefix}.Data");
    }

    [Fact]
    public void A_missing_table_in_an_application_query_is_still_a_failure()
    {
        QueryTagInterceptor.IsMissingMigrationHistory("SELECT 1 FROM \"Identity\".\"Users\"", Postgres(PostgresErrorCodes.UndefinedTable))
            .ShouldBeFalse();
    }
}
