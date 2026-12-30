using System.Net;
using Shared.Contracts.Authorization;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>
/// As condições da autorização por tela, uma por vez (ADR-021): vínculo ativo com o tenant, acesso à tela respondido
/// pelo resolver e a ação cabendo no modo. Cada uma falsa resulta em 403 <c>Authorization.ResourceDenied</c>, sem
/// gravar nada e sem rodar o caso de uso. Módulo não habilitado, tela não concedida e código inexistente são a mesma
/// resposta do resolver (<c>null</c>); quem os distingue é o módulo dono das concessões, não a infraestrutura.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ScreenConditionTests(ApiFactory factory)
{
    [Fact]
    public async Task With_every_condition_the_write_happens()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Write);

        using var response = await ana.Client.WriteProbeScreenAsync(tenants.Alpha, "Pedido 1");

        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        (await factory.ProbeRecordNamesAsync(tenants.Alpha)).ShouldBe(["Pedido 1"]);
    }

    /// <summary>Sem vínculo ativo com o tenant do cabeçalho: a resolução do tenant recusa antes da tela.</summary>
    [Fact]
    public async Task Without_an_active_membership()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Write);

        await ShouldBeDeniedAsync(ana.Client, tenants.Bravo);
    }

    /// <summary>O resolver não responde acesso: módulo não habilitado, tela não concedida ou código fora do catálogo.</summary>
    [Fact]
    public async Task Without_access_to_the_screen()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);

        await ShouldBeDeniedAsync(ana.Client, tenants.Alpha);
    }

    /// <summary>A concessão é de outro tenant: a tela concedida num tenant não vale no outro.</summary>
    [Fact]
    public async Task With_the_screen_granted_only_in_another_tenant()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Write);

        await ShouldBeDeniedAsync(ana.Client, tenants.Bravo);
    }

    /// <summary>A tela está concedida, mas só em Leitura, e a ação é de escrita.</summary>
    [Fact]
    public async Task Writing_with_read_only()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Read);

        await ShouldBeDeniedAsync(ana.Client, tenants.Alpha);
    }

    /// <summary>
    /// A recusa acontece antes do caso de uso e não grava nada: a contagem de execuções da sonda não muda e nenhum
    /// registro aparece no tenant.
    /// </summary>
    private async Task ShouldBeDeniedAsync(HttpClient client, Guid tenant)
    {
        var before = factory.ScreenProbeExecutionCount();

        using var response = await client.WriteProbeScreenAsync(tenant, "Pedido " + Guid.NewGuid().ToString("N")[..6]);

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await response.Content.ReadAsStringAsync());
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("Authorization.ResourceDenied");
        factory.ScreenProbeExecutionCount().ShouldBe(before, "a recusa vem antes do caso de uso");
        (await factory.ProbeRecordNamesAsync(tenant)).ShouldBeEmpty();
    }
}
