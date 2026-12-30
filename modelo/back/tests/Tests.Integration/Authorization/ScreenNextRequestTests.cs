using System.Net;
using Shared.Contracts.Authorization;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>
/// Retirar a tela ou encerrar o vínculo vale na requisição seguinte: a decisão é por requisição, sem cache entre elas
/// (ADR-021).
///
/// Cada teste faz duas chamadas iguais, com a mudança entre elas: a primeira passa, a segunda é recusada. É o par que
/// prova o requisito, porque só a segunda recusada não distinguiria "mudou" de "nunca pôde".
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ScreenNextRequestTests(ApiFactory factory)
{
    [Fact]
    public async Task Revoking_the_screen_cuts_the_next_request()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Read);

        await ShouldPassAsync(ana.Client, tenants.Alpha);
        factory.RevokeScreen(ana, tenants.Alpha);
        await ShouldBeDeniedAsync(ana.Client, tenants.Alpha);
    }

    /// <summary>Encerrar o vínculo corta pela resolução do tenant, e as telas da pessoa no outro tenant não mudam.</summary>
    [Fact]
    public async Task Ending_the_membership_cuts_the_next_request_in_that_tenant_only()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Read);
        factory.GrantScreen(ana, tenants.Bravo, ScreenAccess.Read);

        await ShouldPassAsync(ana.Client, tenants.Alpha);
        await ShouldPassAsync(ana.Client, tenants.Bravo);
        factory.Revoke(ana, tenants.Alpha);

        await ShouldBeDeniedAsync(ana.Client, tenants.Alpha);
        await ShouldPassAsync(ana.Client, tenants.Bravo);
    }

    /// <summary>Conceder vale na requisição seguinte do mesmo jeito: o efeito não é só de retirada.</summary>
    [Fact]
    public async Task Granting_opens_the_next_request()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);

        await ShouldBeDeniedAsync(ana.Client, tenants.Alpha);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Read);
        await ShouldPassAsync(ana.Client, tenants.Alpha);
    }

    private static async Task ShouldPassAsync(HttpClient client, Guid tenant)
    {
        using var response = await client.ReadProbeScreenAsync(tenant);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
    }

    private static async Task ShouldBeDeniedAsync(HttpClient client, Guid tenant)
    {
        using var response = await client.ReadProbeScreenAsync(tenant);
        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await response.Content.ReadAsStringAsync());
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("Authorization.ResourceDenied");
    }
}
