using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Shared.Data.Extensions;

public static class DbUpdateExceptionExtensions
{
    /// <summary>
    /// Verdadeiro quando a gravação violou o índice único de nome <paramref name="indexName"/> no PostgreSQL (SQLSTATE
    /// 23505). Violações de outros índices e outras falhas devolvem falso.
    /// </summary>
    /// <remarks>
    /// Serve ao caso de uso que transforma a corrida perdida num erro de negócio (<c>Result</c>) em vez do 409 genérico
    /// <c>ConstraintConflict</c>: a consulta prévia não protege a concorrência, e o índice único é quem segura a
    /// invariante. Compare com o nome do índice declarado na configuração EF (<c>HasDatabaseName</c>), não com o gerado.
    /// </remarks>
    public static bool IsUniqueViolation(this DbUpdateException exception, string indexName) =>
        exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } postgres
        && postgres.ConstraintName == indexName;
}
