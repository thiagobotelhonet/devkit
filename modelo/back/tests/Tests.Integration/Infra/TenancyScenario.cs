using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Shared;

namespace Tests.Integration.Infra;

/// <summary>
/// Preparação dos testes de tenant (ADR-016): tenants novos a cada teste e uma conta com vínculo ativo em alguns deles,
/// usando o módulo de teste <c>Module.TenancyProbe</c> como endpoint de dado de tenant e dono do vínculo.
/// </summary>
internal static class TenancyScenario
{
    public const string Header = "X-Tenant-Id";
    public const string ProbeContext = "/api/v1/tenancy-probe/context";

    public sealed record Tenants(Guid Alpha, Guid Bravo, Guid Charlie);

    public sealed record Member(Guid UserId, string Subject, HttpClient Client, IReadOnlyDictionary<Guid, Guid> MemberByTenant) : IDisposable
    {
        public void Dispose() => Client.Dispose();
    }

    /// <summary>Três tenants que ninguém mais usa: os testes da coleção compartilham o host e o banco.</summary>
    public static Tenants NewTenants() => new(Guid.CreateVersion7(), Guid.CreateVersion7(), Guid.CreateVersion7());

    /// <summary>Conta local ativa, sem perfil, com vínculo ativo em cada tenant de <paramref name="activeIn"/>, e o cliente dela.</summary>
    public static async Task<Member> MemberAsync(this ApiFactory factory, params Guid[] activeIn)
    {
        var subject = "pessoa|" + Guid.NewGuid();
        var userId = await factory.CreateIdentityAsync(subject);
        var memberships = factory.Memberships();
        var members = activeIn.ToDictionary(tenant => tenant, tenant => memberships.Grant(userId, tenant));
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate(roles: [], subject: subject));
        return new Member(userId, subject, client, members);
    }

    public static ProbeMemberships Memberships(this ApiFactory factory) => factory.Services.GetRequiredService<ProbeMemberships>();

    /// <summary>Encerra o vínculo da conta com o tenant, como faria o módulo dono do vínculo.</summary>
    public static void Revoke(this ApiFactory factory, Member member, Guid tenant) => factory.Memberships().Revoke(member.UserId, tenant);

    public static HttpRequestMessage WithTenant(this HttpRequestMessage request, string? value)
    {
        if (value is not null) request.Headers.TryAddWithoutValidation(Header, value);
        return request;
    }

    public static Task<HttpResponseMessage> GetProbeContextAsync(this HttpClient client, string? tenant) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Get, ProbeContext).WithTenant(tenant));

    /// <summary>Quantas vezes os casos de uso do módulo de teste rodaram: a recusa da entrada não muda o número.</summary>
    public static int ProbeExecutionCount(this ApiFactory factory) =>
        factory.Services.GetRequiredService<ProbeExecutions>().Count;
}

/// <summary>Chamadas ao módulo de teste com dado de tenant.</summary>
internal static class TenancyProbeApi
{
    public const string Records = "/api/v1/tenancy-probe/records";

    public static Task<HttpResponseMessage> CreateRecordAsync(this HttpClient client, Guid tenant, string name) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Post, Records)
        {
            Content = System.Net.Http.Json.JsonContent.Create(new { name }),
        }.WithTenant(tenant.ToString()));

    public static Task<HttpResponseMessage> GetRecordAsync(this HttpClient client, Guid tenant, Guid recordId) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Get, $"{Records}/{recordId}").WithTenant(tenant.ToString()));

    public static Task<HttpResponseMessage> ListRecordsAsync(this HttpClient client, Guid tenant) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Get, Records).WithTenant(tenant.ToString()));

    public static Task<HttpResponseMessage> RenameRecordAsync(this HttpClient client, Guid tenant, Guid recordId, string name) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Put, $"{Records}/{recordId}")
        {
            Content = System.Net.Http.Json.JsonContent.Create(new { name }),
        }.WithTenant(tenant.ToString()));
}
