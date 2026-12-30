using System.Data.Common;
using System.Diagnostics.Metrics;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Shared.Data.Interceptors;

/// <summary>
/// Regra do DBA: toda consulta precisa de <c>TagWith("Module.UseCase")</c> (vira um comentário SQL, visível em pg_stat_activity).
/// O interceptor não bloqueia, mas registra warning e métrica para consultas sem tag, tornando a regra mensurável.
/// </summary>
public sealed class QueryTagInterceptor(ILogger<QueryTagInterceptor> logger) : DbCommandInterceptor
{
    private const string MigrationHistoryTable = "__EFMigrationsHistory";
    // O prefixo é o da rota única de telemetria (ModuleTelemetry.Prefix, em Shared.Observability, que o Shared.Data não
    // referencia).
    public static readonly Meter Meter = new("Modular.Data");
    private static readonly Counter<long> UntaggedQueries = Meter.CreateCounter<long>("db.queries.untagged", description: "Consultas SELECT executadas without TagWith");

    public override InterceptionResult<DbDataReader> ReaderExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result)
    {
        Check(command, eventData);
        return base.ReaderExecuting(command, eventData, result);
    }

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        Check(command, eventData);
        return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
    }

    public override void CommandFailed(DbCommand command, CommandErrorEventData eventData)
    {
        RecordFailure(command, eventData);
        base.CommandFailed(command, eventData);
    }

    public override Task CommandFailedAsync(DbCommand command, CommandErrorEventData eventData, CancellationToken cancellationToken = default)
    {
        RecordFailure(command, eventData);
        return base.CommandFailedAsync(command, eventData, cancellationToken);
    }

    private void Check(DbCommand command, CommandEventData eventData)
    {
        var sql = command.CommandText;
        if (sql.StartsWith("-- ", StringComparison.Ordinal) || IsMigrationHistory(sql) || !sql.TrimStart().StartsWith("SELECT", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var context = eventData.Context?.GetType().Name ?? "unknown";
        UntaggedQueries.Add(1, new KeyValuePair<string, object?>("db.context", context));
        logger.LogDebug("Consulta sem TagWith detectada no contexto {DbContext}", context);
    }

    private void RecordFailure(DbCommand command, CommandErrorEventData eventData)
    {
        if (IsMissingMigrationHistory(command.CommandText, eventData.Exception))
        {
            logger.LogDebug("Histórico de migrações ainda inexistente no contexto {DbContext}; o EF o cria na migração",
                eventData.Context?.GetType().Name ?? "unknown");
            return;
        }

        logger.LogError(
            "Banco falhou ao executar {DatabaseOperation} no contexto {DbContext} após {DurationMs:0.0} ms ({ErrorType})",
            GetOperation(command), eventData.Context?.GetType().Name ?? "unknown", eventData.Duration.TotalMilliseconds, eventData.Exception.GetType().Name);
    }

    /// <summary>
    /// A consulta do EF ao próprio histórico de migrações numa base que ainda não o tem: o EF trata a tabela ausente
    /// (<c>42P01</c>) e a cria em seguida. Acontece em cada módulo no primeiro <c>migrate</c> de uma base nova e não é
    /// falha do banco nem consulta da aplicação sem tag.
    /// </summary>
    public static bool IsMissingMigrationHistory(string commandText, Exception exception) =>
        exception is PostgresException { SqlState: PostgresErrorCodes.UndefinedTable } && IsMigrationHistory(commandText);

    private static bool IsMigrationHistory(string commandText) =>
        commandText.Contains(MigrationHistoryTable, StringComparison.Ordinal);

    private static string GetOperation(DbCommand command)
    {
        if (IsMigrationHistory(command.CommandText))
        {
            return "HistoricoDeMigracoes";
        }

        var firstLine = command.CommandText.AsSpan().TrimStart();
        if (firstLine.StartsWith("-- ", StringComparison.Ordinal))
        {
            firstLine = firstLine[3..];
            var end = firstLine.IndexOfAny('\r', '\n');
            return (end >= 0 ? firstLine[..end] : firstLine).Trim().ToString();
        }

        return command.CommandText.AsSpan().TrimStart().StartsWith("SELECT", StringComparison.OrdinalIgnoreCase)
            ? "QueryWithoutTag"
            : "PersistenciaEF";
    }
}
