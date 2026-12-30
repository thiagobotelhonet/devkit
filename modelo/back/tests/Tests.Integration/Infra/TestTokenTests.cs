using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shared.Contracts.Identity;
using Shouldly;
using Xunit;

namespace Tests.Integration.Infra;

/// <summary>
/// O <see cref="TestToken"/> emite o que o Keycloak emite: a lista de perfis do client da API (vazia para conta sem
/// perfil), <c>email</c> quando informado e <c>email_verified</c> sempre. A assinatura antiga, com um perfil só, continua
/// valendo para os testes que já a usam.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TestTokenTests(ApiFactory factory)
{
    private const string Me = "/api/v1/identity/users/me";

    [Fact]
    public async Task Empty_role_list_authenticates_without_any_role_like_an_account_without_profile()
    {
        Claims(TestToken.Generate(roles: [])).ShouldNotContain(claim => claim.Type == "resource_access");

        using var client = factory.AuthenticatedClient([]);

        var me = await client.GetFromJsonAsync<JsonElement>(Me);
        me.GetProperty("id").GetGuid().ShouldBe(factory.DefaultAccountId);
        me.GetProperty("roles").GetArrayLength().ShouldBe(0);
        (await client.GetAsync("/api/v1/identity/users")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Role_list_grants_every_listed_role()
    {
        using var client = factory.AuthenticatedClient([DefaultRoles.User, DefaultRoles.Administrator]);

        var me = await client.GetFromJsonAsync<JsonElement>(Me);

        me.GetProperty("roles").EnumerateArray().Select(role => role.GetString())
            .ShouldBe([DefaultRoles.User, DefaultRoles.Administrator], ignoreOrder: true);
    }

    [Fact]
    public void Single_role_signature_and_defaults_keep_their_meaning()
    {
        Roles(TestToken.Generate()).ShouldBe([DefaultRoles.Administrator]);
        Roles(TestToken.Generate(DefaultRoles.User)).ShouldBe([DefaultRoles.User]);
        Roles(TestToken.Generate(role: "unknown")).ShouldBe(["unknown"]);
        Roles(TestToken.Generate(roles: null)).ShouldBe([DefaultRoles.Administrator]);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Email_is_optional_and_email_verified_is_always_present(bool verified)
    {
        const string email = "pessoa.token@example.test";
        foreach (var token in new[]
        {
            TestToken.Generate(roles: [DefaultRoles.User], email: email, emailVerified: verified),
            TestToken.Generate(DefaultRoles.User, email: email, emailVerified: verified),
        })
        {
            var claims = Claims(token);
            claims.Single(claim => claim.Type == "email").Value.ShouldBe(email);
            claims.Single(claim => claim.Type == "email_verified").Value.ShouldBe(verified ? "true" : "false");
        }

        var withoutEmail = Claims(TestToken.Generate());
        withoutEmail.ShouldNotContain(claim => claim.Type == "email");
        withoutEmail.Single(claim => claim.Type == "email_verified").Value.ShouldBe("true");
    }

    private static List<System.Security.Claims.Claim> Claims(string token) =>
        new JwtSecurityTokenHandler().ReadJwtToken(token).Claims.ToList();

    private static string[] Roles(string token)
    {
        var resourceAccess = Claims(token).Single(claim => claim.Type == "resource_access").Value;
        using var json = JsonDocument.Parse(resourceAccess);
        return json.RootElement.GetProperty(TestIdentityProvider.Audience).GetProperty("roles").EnumerateArray()
            .Select(role => role.GetString()!).ToArray();
    }
}
