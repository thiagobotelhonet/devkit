using System.Net;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Module.Identity.Shared;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Security;

/// <summary>
/// 401 de conta sem conta local ativa, com código próprio, diferente do 401 de sessão vencida.
/// Token revogado com a conta ativa continua sendo sessão vencida.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class LocalAccountNotActiveTests(ApiFactory factory)
{
    private const string Me = "/api/v1/identity/users/me";
    private const string Code = "Identity.LocalAccountNotActive";

    [Fact]
    public async Task Account_without_local_account_gets_the_code()
    {
        using var response = await GetMeAsync(TestToken.Generate(roles: [], subject: "sem-conta|" + Guid.NewGuid()));

        await ShouldHaveCodeAsync(response);
    }

    [Fact]
    public async Task Disabled_local_account_gets_the_code()
    {
        var subject = await AccountAsync(active: false, revoke: false);

        using var response = await GetMeAsync(TestToken.Generate(roles: [], subject: subject));

        await ShouldHaveCodeAsync(response);
    }

    [Fact]
    public async Task Disabled_local_account_with_revoked_token_still_gets_the_code()
    {
        var subject = await AccountAsync(active: false, revoke: true);

        using var response = await GetMeAsync(TestToken.Generate(roles: [], subject: subject, issuedAt: DateTimeOffset.UtcNow.AddSeconds(-30)));

        await ShouldHaveCodeAsync(response);
    }

    [Fact]
    public async Task Deleted_local_account_gets_the_code()
    {
        var subject = "excluida|" + Guid.NewGuid();
        var id = await factory.CreateIdentityAsync(subject);
        await factory.WithServiceAsync(sp => sp.GetRequiredService<IdentityDbContext>().Database.ExecuteSqlRawAsync(
            "UPDATE \"Identity\".\"Users\" SET \"DeletedAt\" = now() WHERE \"Id\" = {0}", id));

        using var response = await GetMeAsync(TestToken.Generate(roles: [], subject: subject));

        await ShouldHaveCodeAsync(response);
    }

    [Fact]
    public async Task Revoked_token_of_active_account_is_an_ended_session_without_the_code()
    {
        var subject = await AccountAsync(active: true, revoke: true);

        using var response = await GetMeAsync(TestToken.Generate(roles: [], subject: subject, issuedAt: DateTimeOffset.UtcNow.AddSeconds(-30)));

        await ShouldNotHaveCodeAsync(response);
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("expired")]
    [InlineData("signature")]
    public async Task Missing_expired_or_invalid_token_has_no_code(string kind)
    {
        using var attacker = RSA.Create(2048);
        var token = kind switch
        {
            "missing" => null,
            "expired" => TestToken.Generate(issuedAt: DateTimeOffset.UtcNow.AddMinutes(-20)),
            "signature" => TestToken.Generate(key: new RsaSecurityKey(attacker) { KeyId = TestIdentityProvider.Key.KeyId }),
            _ => throw new InvalidOperationException(),
        };

        using var response = await GetMeAsync(token);

        await ShouldNotHaveCodeAsync(response);
    }

    private async Task<string> AccountAsync(bool active, bool revoke)
    {
        var subject = "conta|" + Guid.NewGuid();
        var id = await factory.CreateIdentityAsync(subject);
        await factory.WithServiceAsync(async sp =>
        {
            var db = sp.GetRequiredService<IdentityDbContext>();
            var user = await db.Users.SingleAsync(x => x.Id == id);
            user.UpdateAccess(active, revoke ? DateTimeOffset.UtcNow : DateTimeOffset.UnixEpoch);
            return await db.SaveChangesAsync();
        });
        return subject;
    }

    private async Task<HttpResponseMessage> GetMeAsync(string? token)
    {
        using var client = factory.CreateClient();
        if (token is not null) client.DefaultRequestHeaders.Authorization = new("Bearer", token);
        return await client.GetAsync(Me);
    }

    private static async Task ShouldHaveCodeAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        response.Headers.WwwAuthenticate.ShouldContain(h => h.Scheme == "Bearer");
        var problem = await TestProblemDetails.ReadAsync(response);
        problem.Code.ShouldBe(Code);
        problem.Title.ShouldBe("Conta sem acesso.");
    }

    private static async Task ShouldNotHaveCodeAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        var body = await response.Content.ReadAsStringAsync();
        if (body.Length > 0) (await TestProblemDetails.ReadAsync(response)).Code.ShouldBeNull();
    }
}
