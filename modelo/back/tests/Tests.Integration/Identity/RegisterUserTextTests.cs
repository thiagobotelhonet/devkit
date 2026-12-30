using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Shared;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Identity;

/// <summary>
/// Texto que o PostgreSQL não grava (o NUL, por exemplo) é erro de validação do campo, e não 500: sem a recusa no
/// validator, o NUL chega ao banco, que responde 22021, e a API devolve erro inesperado.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class RegisterUserTextTests(ApiFactory factory)
{
    [Theory]
    [InlineData("Subject")]
    [InlineData("UserName")]
    [InlineData("UserEmail")]
    public async Task Character_the_database_does_not_store_is_a_validation_error_of_the_field(string field)
    {
        var subject = "text|" + Guid.NewGuid();
        using var client = factory.AuthenticatedClient();

        using var response = await client.PostAsJsonAsync("/api/v1/identity/users", new
        {
            subject = field == "Subject" ? subject + "\0" : subject,
            userName = field == "UserName" ? "Maria\0" : "Maria",
            userEmail = field == "UserEmail" ? "maria\0@example.test" : "maria@example.test",
        });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest, await response.Content.ReadAsStringAsync());
        var problem = await TestProblemDetails.ReadAsync(response);
        problem.Code.ShouldBe("Validation");
        problem.Errors.ShouldNotBeNull().Keys.ShouldBe(new[] { field });
        (await factory.WithServiceAsync(sp => sp.GetRequiredService<IdentityDbContext>().Users.IgnoreQueryFilters()
            .AnyAsync(u => u.Subject == subject))).ShouldBeFalse();
    }
}
