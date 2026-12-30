using System.Net;
using System.Net.Http.Json;
using Shared.Contracts.Authorization;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>
/// A entidade da sonda é dado de tenant, e o isolamento entre tenants vale para ela como para qualquer dado de tenant
/// (ADR-016). Sem isto, a prova das condições da tela estaria apoiada numa tabela que vaza.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class AuthorizationProbeTenancyTests(ApiFactory factory)
{
    [Fact]
    public async Task A_record_written_in_one_tenant_does_not_appear_in_the_other()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await GrantedInBothAsync(tenants);

        using (var written = await ana.Client.WriteProbeScreenAsync(tenants.Alpha, "Pedido do Alfa"))
            written.StatusCode.ShouldBe(HttpStatusCode.Created, await written.Content.ReadAsStringAsync());

        (await NamesAsync(ana.Client, tenants.Alpha)).ShouldBe(["Pedido do Alfa"]);
        (await NamesAsync(ana.Client, tenants.Bravo)).ShouldBeEmpty();
    }

    /// <summary>O índice único inclui o tenant: o mesmo nome nos dois tenants não é conflito.</summary>
    [Fact]
    public async Task The_same_name_is_allowed_in_both_tenants()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await GrantedInBothAsync(tenants);

        using var first = await ana.Client.WriteProbeScreenAsync(tenants.Alpha, "Pedido 1");
        using var second = await ana.Client.WriteProbeScreenAsync(tenants.Bravo, "Pedido 1");

        first.StatusCode.ShouldBe(HttpStatusCode.Created, await first.Content.ReadAsStringAsync());
        second.StatusCode.ShouldBe(HttpStatusCode.Created, await second.Content.ReadAsStringAsync());
    }

    private async Task<TenancyScenario.Member> GrantedInBothAsync(TenancyScenario.Tenants tenants)
    {
        var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Write);
        factory.GrantScreen(ana, tenants.Bravo, ScreenAccess.Write);
        return ana;
    }

    private static async Task<IReadOnlyList<string>> NamesAsync(HttpClient client, Guid tenant)
    {
        using var response = await client.ReadProbeScreenAsync(tenant);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<ProbeScreenList>())!.Names;
    }

    private sealed record ProbeScreenList(IReadOnlyList<string> Names);
}
