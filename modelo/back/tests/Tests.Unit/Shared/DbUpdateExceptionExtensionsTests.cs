using Microsoft.EntityFrameworkCore;
using Npgsql;
using Shared.Data.Extensions;
using Shouldly;

namespace Tests.Unit.Shared;

public sealed class DbUpdateExceptionExtensionsTests
{
    private const string Index = "IX_Items_Code";

    [Fact]
    public void Unique_violation_of_the_named_index_is_recognized() =>
        Update(PostgresErrorCodes.UniqueViolation, Index).IsUniqueViolation(Index).ShouldBeTrue();

    [Theory]
    [InlineData(PostgresErrorCodes.UniqueViolation, "IX_Items_Other")]
    [InlineData(PostgresErrorCodes.UniqueViolation, null)]
    [InlineData(PostgresErrorCodes.ForeignKeyViolation, Index)]
    [InlineData(PostgresErrorCodes.ExclusionViolation, Index)]
    public void Other_index_or_other_failure_is_not_this_unique_violation(string sqlState, string? constraint) =>
        Update(sqlState, constraint).IsUniqueViolation(Index).ShouldBeFalse();

    [Fact]
    public void Failure_without_a_database_cause_is_not_a_unique_violation() =>
        new DbUpdateException("falha", new InvalidOperationException()).IsUniqueViolation(Index).ShouldBeFalse();

    private static DbUpdateException Update(string sqlState, string? constraint) =>
        new("falha", new PostgresException("mensagem", "ERROR", "ERROR", sqlState, constraintName: constraint));
}
