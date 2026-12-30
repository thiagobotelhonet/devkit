using System.Net;
using System.Net.Http.Json;
using Npgsql;
using Shared.Http.Endpoints;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Reliability;

/// <summary>
/// Comando que não obtém a trava de consistência dentro do <c>lock_timeout</c> recebe do PostgreSQL a recusa 55P03 crua,
/// fora do <c>SaveChanges</c>. O Npgsql a marca como transitória, mas a resposta é de concorrência (503
/// <c>ResourceBusy</c>), não de banco fora do ar (<c>DatabaseUnavailable</c>).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class CommandLockTimeoutTests(ApiFactory factory)
{
    [Fact]
    public async Task Command_that_cannot_take_the_lock_answers_resource_busy()
    {
        await using var impatient = factory.WithWebHostBuilder(b => b
            .UseSetting("Transactions:LockTimeoutSeconds", "1")
            .UseSetting("Transactions:MaxAttempts", "1")
            .UseSetting("Database:MigrateOnStartup", "false")
            .UseSetting("Outbox:Enabled", "false"));
        using var client = impatient.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate());
        await using var holder = new NpgsqlConnection(factory.ConnectionString);
        await holder.OpenAsync();
        await using var transaction = await holder.BeginTransactionAsync();
        // A mesma trava de [Command] sem argumento no módulo Identity (chave = nome do módulo).
        await using (var hold = new NpgsqlCommand("SELECT pg_advisory_xact_lock(@key)", holder, transaction))
        {
            hold.Parameters.AddWithValue("key", ConsistencyKey.LockIdOf("Identity"));
            await hold.ExecuteNonQueryAsync();
        }

        using var response = await client.PostAsJsonAsync("/api/v1/identity/users",
            new { subject = "busy|" + Guid.NewGuid(), userName = "Pessoa em espera", userEmail = "busy@example.test" });

        response.StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
        var problem = await TestProblemDetails.ReadAsync(response);
        problem.Code.ShouldBe("ResourceBusy");
        problem.Detail.ShouldBe("Recurso ocupado. Tente novamente.");
    }
}
