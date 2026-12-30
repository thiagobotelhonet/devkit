using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.AuthorizationProbe.Shared;
using Shared.Contracts.Authorization;

namespace Tests.Integration.Infra;

/// <summary>
/// Preparação dos testes da autorização por tela (ADR-021): soma ao cenário de tenant, que já dá tenants e vínculo
/// ativo, a concessão da tela em memória, usando <c>Module.AuthorizationProbe</c> como funcionalidade de módulo de
/// negócio. Os tenants são novos a cada teste, então os registros da sonda de um teste não aparecem no outro.
/// </summary>
internal static class AuthorizationScenario
{
    public const string ProbeRecords = "/api/v1/authorization-probe/records";

    /// <summary>A tela que os slices de prova declaram.</summary>
    public const string ProbeScreen = AuthorizationProbeModule.ProbeScreenCode;

    public static ProbeScreenGrants ScreenGrants(this ApiFactory factory) =>
        factory.Services.GetRequiredService<ProbeScreenGrants>();

    /// <summary>Concede a tela de prova à conta no tenant, pelo membro que o vínculo dela tem ali.</summary>
    public static void GrantScreen(this ApiFactory factory, TenancyScenario.Member member, Guid tenant, ScreenAccess access) =>
        factory.ScreenGrants().Grant(tenant, member.MemberByTenant[tenant], access);

    /// <summary>Retira a concessão, como faria o módulo dono das concessões.</summary>
    public static void RevokeScreen(this ApiFactory factory, TenancyScenario.Member member, Guid tenant) =>
        factory.ScreenGrants().Revoke(tenant, member.MemberByTenant[tenant]);

    /// <summary>Quantas vezes os casos de uso da sonda rodaram: a recusa da autorização não muda o número.</summary>
    public static int ScreenProbeExecutionCount(this ApiFactory factory) =>
        factory.Services.GetRequiredService<ScreenProbeExecutions>().Count;

    /// <summary>Os nomes gravados pela sonda nos tenants informados, lidos sem o filtro do EF.</summary>
    public static Task<List<string>> ProbeRecordNamesAsync(this ApiFactory factory, params Guid[] tenants) =>
        factory.WithServiceAsync(sp => sp.GetRequiredService<AuthorizationProbeDbContext>().Records
            .IgnoreQueryFilters().AsNoTracking().Where(r => tenants.Contains(r.TenantId))
            .OrderBy(r => r.Name).Select(r => r.Name).ToListAsync());

    public static Task<HttpResponseMessage> ReadProbeScreenAsync(this HttpClient client, Guid? tenant) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Get, ProbeRecords).WithTenant(tenant?.ToString()));

    public static Task<HttpResponseMessage> WriteProbeScreenAsync(this HttpClient client, Guid? tenant, string name) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Post, ProbeRecords)
        {
            Content = System.Net.Http.Json.JsonContent.Create(new { name }),
        }.WithTenant(tenant?.ToString()));
}
