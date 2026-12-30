using System.Net;
using System.Net.Http.Json;
using Shared.Contracts.Authorization;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>Leitura consulta, Escrita grava, e Escrita contém Leitura (ADR-021).</summary>
[Collection(ApiCollection.Name)]
public sealed class ScreenModeTests(ApiFactory factory)
{
    [Fact]
    public async Task Read_can_query()
    {
        var (tenant, ana) = await GrantedAsync(ScreenAccess.Read);
        using var _ = ana;

        using var response = await ana.Client.ReadProbeScreenAsync(tenant);

        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Read_cannot_write()
    {
        var (tenant, ana) = await GrantedAsync(ScreenAccess.Read);
        using var _ = ana;

        using var response = await ana.Client.WriteProbeScreenAsync(tenant, "Pedido 1");

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await response.Content.ReadAsStringAsync());
        (await factory.ProbeRecordNamesAsync(tenant)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Write_can_write()
    {
        var (tenant, ana) = await GrantedAsync(ScreenAccess.Write);
        using var _ = ana;

        using var response = await ana.Client.WriteProbeScreenAsync(tenant, "Pedido 1");

        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        (await factory.ProbeRecordNamesAsync(tenant)).ShouldBe(["Pedido 1"]);
    }

    /// <summary>Escrita contém Leitura: quem tem Escrita também consulta, sem concessão separada.</summary>
    [Fact]
    public async Task Write_can_also_query()
    {
        var (tenant, ana) = await GrantedAsync(ScreenAccess.Write);
        using var _ = ana;

        using (var written = await ana.Client.WriteProbeScreenAsync(tenant, "Pedido 1"))
            written.StatusCode.ShouldBe(HttpStatusCode.Created, await written.Content.ReadAsStringAsync());
        using var response = await ana.Client.ReadProbeScreenAsync(tenant);

        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        (await response.Content.ReadFromJsonAsync<ProbeScreenList>())!.Names.ShouldBe(["Pedido 1"]);
    }

    private async Task<(Guid Tenant, TenancyScenario.Member Ana)> GrantedAsync(ScreenAccess access)
    {
        var tenant = TenancyScenario.NewTenants().Alpha;
        var ana = await factory.MemberAsync(tenant);
        factory.GrantScreen(ana, tenant, access);
        return (tenant, ana);
    }

    private sealed record ProbeScreenList(IReadOnlyList<string> Names);
}
