using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Shared.Data.Transactions;
using Shared.WebHost.Middleware;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Matriz exceção → status e código estável do <c>GlobalExceptionHandler</c>. A recusa do banco por trava (55P03, 40001,
/// 40P01) é concorrência, não banco fora do ar, também quando a <c>PostgresException</c> chega crua, de uma consulta fora
/// do <c>SaveChanges</c>: o Npgsql a marca como transitória, e ela não pode cair em <c>DatabaseUnavailable</c>.
/// </summary>
public sealed class GlobalExceptionHandlerTests
{
    private const string PrivateMessage = "mensagem-interna-da-excecao";
    private const string Busy = "Recurso ocupado. Tente novamente.";
    private const string Conflict = "A operação conflita com um recurso existente.";
    private const string Unavailable = "Dependência temporariamente indisponível.";
    private const string Unexpected = "Ocorreu um erro inesperado. Informe o traceId ao suporte.";

    [Theory]
    [InlineData("commit-outcome-unknown", 503, "CommitOutcomeUnknown", "Resultado não confirmado. Consulte o recurso antes de reenviar.")]
    [InlineData("concurrency", 409, "ConcurrencyConflict", "O recurso foi alterado. Atualize os dados e tente novamente.")]
    [InlineData("connection-timeout", 503, "DatabaseUnavailable", Unavailable)]
    [InlineData("raw-53300", 503, "DatabaseUnavailable", Unavailable)]
    [InlineData("save-23505", 409, "ConstraintConflict", Conflict)]
    [InlineData("save-23P01", 409, "ConstraintConflict", Conflict)]
    [InlineData("raw-23505", 409, "ConstraintConflict", Conflict)]
    [InlineData("save-55P03", 503, "ResourceBusy", Busy)]
    [InlineData("raw-55P03", 503, "ResourceBusy", Busy)]
    [InlineData("raw-40001", 503, "ResourceBusy", Busy)]
    [InlineData("raw-40P01", 503, "ResourceBusy", Busy)]
    [InlineData("raw-42P01", 500, "UnexpectedError", Unexpected)]
    [InlineData("unexpected", 500, "UnexpectedError", Unexpected)]
    public async Task Each_failure_answers_its_status_and_stable_code(string failure, int status, string code, string detail)
    {
        var (statusCode, problem) = await HandleAsync(Create(failure));

        statusCode.ShouldBe(status);
        problem.GetProperty("status").GetInt32().ShouldBe(status);
        problem.GetProperty("code").GetString().ShouldBe(code);
        problem.GetProperty("type").GetString().ShouldBe("urn:problem:" + code);
        problem.GetProperty("detail").GetString().ShouldBe(detail);
        problem.GetProperty("traceId").GetString().ShouldNotBeNullOrWhiteSpace();
        problem.GetRawText().ShouldNotContain(PrivateMessage);
    }

    [Fact]
    public async Task Unknown_commit_outcome_carries_the_operation_id_to_look_up_the_resource()
    {
        var operationId = Guid.NewGuid();

        var (_, problem) = await HandleAsync(new CommitOutcomeUnknownException(operationId, new TimeoutException(PrivateMessage)));

        problem.GetProperty("operationId").GetGuid().ShouldBe(operationId);
    }

    /// <summary>
    /// "save-*" é como o EF entrega a recusa do banco ao gravar (<c>DbUpdateException</c>); "raw-*" é a
    /// <c>PostgresException</c> crua de uma consulta, como a do <c>pg_advisory_xact_lock</c> do comando.
    /// </summary>
    private static Exception Create(string failure) => failure switch
    {
        "commit-outcome-unknown" => new CommitOutcomeUnknownException(Guid.NewGuid(), new TimeoutException(PrivateMessage)),
        "concurrency" => new DbUpdateConcurrencyException(PrivateMessage),
        "connection-timeout" => new NpgsqlException(PrivateMessage, new TimeoutException()),
        "unexpected" => new InvalidOperationException(PrivateMessage),
        _ when failure.StartsWith("save-", StringComparison.Ordinal) => new DbUpdateException(PrivateMessage, Postgres(failure["save-".Length..])),
        _ when failure.StartsWith("raw-", StringComparison.Ordinal) => Postgres(failure["raw-".Length..]),
        _ => throw new ArgumentOutOfRangeException(nameof(failure), failure, "Caso de teste desconhecido."),
    };

    private static PostgresException Postgres(string sqlState) => new(PrivateMessage, "ERROR", "ERROR", sqlState);

    private static async Task<(int Status, JsonElement Problem)> HandleAsync(Exception exception)
    {
        await using var services = new ServiceCollection().AddLogging().BuildServiceProvider();
        var context = new DefaultHttpContext { RequestServices = services };
        context.Response.Body = new MemoryStream();
        var handler = new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance);

        (await handler.TryHandleAsync(context, exception, CancellationToken.None)).ShouldBeTrue();

        context.Response.Body.Position = 0;
        using var document = await JsonDocument.ParseAsync(context.Response.Body);
        return (context.Response.StatusCode, document.RootElement.Clone());
    }
}
