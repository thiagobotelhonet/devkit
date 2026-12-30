using System.Diagnostics.CodeAnalysis;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Shared;
using Shared.Contracts.Identity;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Security;

/// <summary>
/// Nesta fase só o administrador da plataforma entra (RN-AUT-01): a conta sem o perfil
/// <c>Administrator</c> recebe, em toda rota autenticada, o mesmo 401 da conta sem vínculo, que o front leva à página de
/// conta sem acesso. A fábrica dos testes desliga a recusa para os módulos de prova; aqui ela volta ligada, como em
/// produção.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class PlatformAccessTests(ApiFactory factory) : IDisposable
{
    private const string Me = "/api/v1/identity/users/me";
    private const string Users = "/api/v1/identity/users";
    private const string Code = "Identity.LocalAccountNotActive";

    private readonly WebApplicationFactory<Program> platform =
        factory.WithWebHostBuilder(builder => builder.UseSetting("Oidc:RequireAdministratorRole", "true"));

    public void Dispose() => platform.Dispose();

    [Fact]
    public async Task Platform_administrator_with_active_link_gets_in()
    {
        var subject = await LinkedAsync(active: true);
        var token = TestToken.Generate(DefaultRoles.Administrator, subject: subject);

        using var me = await GetAsync(Me, token);
        using var users = await GetAsync(Users, token);

        me.StatusCode.ShouldBe(HttpStatusCode.OK);
        users.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Account_with_user_and_administrator_profiles_gets_in()
    {
        var subject = await LinkedAsync(active: true);

        using var me = await GetAsync(Me, TestToken.Generate([DefaultRoles.User, DefaultRoles.Administrator], subject: subject));

        me.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Theory]
    [InlineData("Paulo, perfil Usuário", DefaultRoles.User, true, true)]
    [InlineData("Lia, sem perfil", null, true, true)]
    [InlineData("Davi, vínculo desativado", DefaultRoles.Administrator, true, false)]
    [InlineData("Igor, sem vínculo", DefaultRoles.Administrator, false, false)]
    public async Task Any_other_account_gets_the_no_access_refusal(string who, string? role, bool linked, bool active)
    {
        _ = who;
        var subject = linked ? await LinkedAsync(active) : "sem-vinculo|" + Guid.NewGuid();
        var token = TestToken.Generate(role is null ? [] : [role], subject: subject);

        using var me = await GetAsync(Me, token);
        using var users = await GetAsync(Users, token);

        await ShouldBeNoAccessAsync(me);
        await ShouldBeNoAccessAsync(users);
    }

    /// <summary>RN-AUT-24: o perfil retirado no Keycloak vale no próximo token, até 5 minutos depois.</summary>
    [Fact]
    public async Task Profile_removed_in_the_provider_refuses_the_next_token()
    {
        var subject = await LinkedAsync(active: true);

        using var before = await GetAsync(Me, TestToken.Generate(DefaultRoles.Administrator, subject: subject));
        using var after = await GetAsync(Me, TestToken.Generate(roles: [], subject: subject));

        before.StatusCode.ShouldBe(HttpStatusCode.OK);
        await ShouldBeNoAccessAsync(after);
    }

    /// <summary>
    /// Nenhuma rota autenticada responde dado à conta sem o perfil (RN-AUT-01). Os metadados de autorização só existem no
    /// host montado, por isso o teste percorre o <see cref="EndpointDataSource"/>.
    /// </summary>
    [Fact]
    public async Task Every_authenticated_route_refuses_the_user_profile()
    {
        var token = TestToken.Generate(DefaultRoles.User, subject: await LinkedAsync(active: true));
        _ = platform.CreateClient();
        var routes = platform.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<IAuthorizeData>() is not null && e.Metadata.GetMetadata<IAllowAnonymous>() is null)
            .Select(e => (Method: e.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods is [var method, ..] ? method : "GET",
                Path: "/" + Concrete(e.RoutePattern.RawText ?? "")))
            .Distinct()
            .ToList();

        routes.ShouldNotBeEmpty();
        foreach (var (method, path) in routes)
        {
            using var response = await SendAsync(new HttpMethod(method), path, token);
            response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized, $"{method} {path}");
            (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe(Code, $"{method} {path}");
        }
    }

    /// <summary>Troca cada parâmetro de rota por um valor que casa com as restrições comuns (guid, int, texto).</summary>
    private static string Concrete(string pattern) =>
        System.Text.RegularExpressions.Regex.Replace(pattern.TrimStart('/'), @"\{[^}]+\}",
            match => match.Value.Contains(":int", StringComparison.Ordinal) || match.Value.Contains(":long", StringComparison.Ordinal)
                ? "1" : Guid.NewGuid().ToString());

    private async Task<string> LinkedAsync(bool active)
    {
        var subject = "conta|" + Guid.NewGuid();
        var id = await factory.CreateIdentityAsync(subject);
        if (!active)
            await factory.WithServiceAsync(async sp =>
            {
                var db = sp.GetRequiredService<IdentityDbContext>();
                var user = await db.Users.SingleAsync(x => x.Id == id);
                user.UpdateAccess(false, DateTimeOffset.UnixEpoch);
                return await db.SaveChangesAsync();
            });
        return subject;
    }

    private Task<HttpResponseMessage> GetAsync(string path, string token) => SendAsync(HttpMethod.Get, path, token);

    [SuppressMessage("Reliability", "CA2000", Justification = "O chamador descarta a resposta; o cliente vive o teste.")]
    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string token)
    {
        var client = platform.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", token);
        using var request = new HttpRequestMessage(method, path);
        if (method != HttpMethod.Get && method != HttpMethod.Delete)
            request.Content = new StringContent("{}", Encoding.UTF8, "application/json");
        return await client.SendAsync(request);
    }

    private static async Task ShouldBeNoAccessAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        var problem = await TestProblemDetails.ReadAsync(response);
        problem.Code.ShouldBe(Code);
        problem.Title.ShouldBe("Conta sem acesso.");
    }
}
