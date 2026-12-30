using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.IdentityModel.Tokens;
using Shared.Contracts.Identity;
namespace Tests.Integration.Infra;
public static class TestToken
{
    /// <summary>
    /// Token com um perfil só (<paramref name="role"/>) no client da API; equivale a <c>Generate([role], ...)</c>.
    /// <paramref name="email"/> e <paramref name="emailVerified"/> seguem a outra sobrecarga.
    /// </summary>
    public static string Generate(string role = DefaultRoles.Administrator, string name = "Usuário de Teste", Guid? id = null,
        string? subject = null, string? issuer = null, string? audience = null, int lifetimeSeconds = 300,
        string type = "Bearer", IEnumerable<Claim>? additional = null, SecurityKey? key = null, DateTimeOffset? issuedAt = null,
        string? email = null, bool emailVerified = true) =>
        Generate(new[] { role }, name, id, subject, issuer, audience, lifetimeSeconds, type, additional, key, issuedAt, email, emailVerified);

    /// <summary>
    /// Token com a lista de perfis do client da API em <paramref name="roles"/>; nulo vale
    /// <see cref="DefaultRoles.Administrator"/>, e lista vazia gera token sem <c>resource_access</c>, como o Keycloak emite
    /// para conta sem perfil no client. A claim <c>email</c> só sai quando <paramref name="email"/> não é nulo;
    /// <c>email_verified</c> sai sempre, com <paramref name="emailVerified"/>, como o Keycloak emite com o escopo <c>email</c>.
    /// </summary>
    public static string Generate(IEnumerable<string>? roles, string name = "Usuário de Teste", Guid? id = null,
        string? subject = null, string? issuer = null, string? audience = null, int lifetimeSeconds = 300,
        string type = "Bearer", IEnumerable<Claim>? additional = null, SecurityKey? key = null, DateTimeOffset? issuedAt = null,
        string? email = null, bool emailVerified = true)
    {
        var now = issuedAt ?? DateTimeOffset.UtcNow;
        var granted = (roles ?? [DefaultRoles.Administrator]).ToArray();
        var claims = new List<Claim>
        {
            new("sub", subject ?? id?.ToString() ?? TestIdentityProvider.DefaultSubject),
            new("name", name), new("preferred_username", "test-user"),
            new("iat", now.ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64),
            new("typ", type),
            new("email_verified", emailVerified ? "true" : "false", ClaimValueTypes.Boolean),
        };
        if (email is not null) claims.Add(new("email", email));
        if (granted.Length > 0)
            claims.Add(new("resource_access", JsonSerializer.Serialize(new Dictionary<string, object> { [TestIdentityProvider.Audience] = new { roles = granted } }), JsonClaimValueTypes.Json));
        if (additional is not null) claims.AddRange(additional);
        var token = new JwtSecurityToken(issuer ?? TestIdentityProvider.Issuer, audience ?? TestIdentityProvider.Audience,
            claims, expires: now.AddSeconds(lifetimeSeconds).UtcDateTime,
            signingCredentials: new SigningCredentials(key ?? TestIdentityProvider.Key, SecurityAlgorithms.RsaSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    public static HttpClient AuthenticatedClient(this ApiFactory factory, string role = DefaultRoles.Administrator, string name = "Usuário de Teste") =>
        factory.AuthenticatedClient(new[] { role }, name);

    /// <summary>Cliente com a lista de perfis; <c>[]</c> autentica a conta padrão sem nenhum perfil.</summary>
    public static HttpClient AuthenticatedClient(this ApiFactory factory, IEnumerable<string>? roles, string name = "Usuário de Teste")
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", Generate(roles, name));
        return client;
    }
}
