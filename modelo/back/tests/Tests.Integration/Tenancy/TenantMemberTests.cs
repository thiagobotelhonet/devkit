using System.Net;
using System.Net.Http.Json;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// A resolução do vínculo devolve o membro que a conta é no tenant, e o contexto da requisição o publica, para quem
/// concede acesso dentro do tenant não precisar de outra consulta entre módulos (ADR-016, item 2).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantMemberTests(ApiFactory factory)
{
    [Fact]
    public async Task The_published_member_is_the_member_of_that_tenant()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);

        using var response = await ana.Client.GetProbeContextAsync(tenants.Alpha.ToString());

        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        var context = await response.Content.ReadFromJsonAsync<ProbeContext>();
        context.ShouldNotBeNull();
        context.MemberId.ShouldBe(ana.MemberByTenant[tenants.Alpha]);
    }

    /// <summary>A mesma conta é um membro diferente em cada tenant: o membro publicado acompanha o tenant selecionado.</summary>
    [Fact]
    public async Task The_member_changes_with_the_selected_tenant()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);

        using var alpha = await ana.Client.GetProbeContextAsync(tenants.Alpha.ToString());
        using var bravo = await ana.Client.GetProbeContextAsync(tenants.Bravo.ToString());

        var inAlpha = await alpha.Content.ReadFromJsonAsync<ProbeContext>();
        var inBravo = await bravo.Content.ReadFromJsonAsync<ProbeContext>();
        inAlpha!.MemberId.ShouldBe(ana.MemberByTenant[tenants.Alpha]);
        inBravo!.MemberId.ShouldBe(ana.MemberByTenant[tenants.Bravo]);
        inBravo.MemberId.ShouldNotBe(inAlpha.MemberId);
    }

    /// <summary>Mesma forma do record local de TenantResolutionTests: a API serializa enum como texto.</summary>
    private sealed record ProbeContext(Guid? TenantId, string? Origin, Guid? MemberId);

    /// <summary>Sem vínculo ativo não há membro, e a requisição já é recusada na entrada, sem rodar o caso de uso.</summary>
    [Fact]
    public async Task Without_an_active_membership_there_is_no_member_and_the_request_is_refused()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        var before = factory.ProbeExecutionCount();

        using var response = await ana.Client.GetProbeContextAsync(tenants.Charlie.ToString());

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await response.Content.ReadAsStringAsync());
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("Authorization.ResourceDenied");
        factory.ProbeExecutionCount().ShouldBe(before);
    }

    /// <summary>O comando reconfere o vínculo sob a trava e republica o membro resolvido ali.</summary>
    [Fact]
    public async Task A_command_sees_the_member_resolved_under_the_lock()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        var name = "Pedido " + Guid.NewGuid().ToString("N")[..8];

        using var created = await ana.Client.CreateRecordAsync(tenants.Alpha, name);

        created.StatusCode.ShouldBe(HttpStatusCode.Created, await created.Content.ReadAsStringAsync());
        using var context = await ana.Client.GetProbeContextAsync(tenants.Alpha.ToString());
        var seen = await context.Content.ReadFromJsonAsync<ProbeContext>();
        seen!.MemberId.ShouldBe(ana.MemberByTenant[tenants.Alpha]);
    }

    /// <summary>Encerrado o vínculo entre duas requisições, a seguinte não tem membro e é recusada; o outro tenant segue.</summary>
    [Fact]
    public async Task After_the_membership_ends_the_next_request_has_no_member()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);

        using (var before = await ana.Client.GetProbeContextAsync(tenants.Alpha.ToString()))
            before.StatusCode.ShouldBe(HttpStatusCode.OK, await before.Content.ReadAsStringAsync());

        factory.Revoke(ana, tenants.Alpha);

        using var alpha = await ana.Client.GetProbeContextAsync(tenants.Alpha.ToString());
        using var bravo = await ana.Client.GetProbeContextAsync(tenants.Bravo.ToString());

        alpha.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await alpha.Content.ReadAsStringAsync());
        bravo.StatusCode.ShouldBe(HttpStatusCode.OK, await bravo.Content.ReadAsStringAsync());
        var inBravo = await bravo.Content.ReadFromJsonAsync<ProbeContext>();
        inBravo!.MemberId.ShouldBe(ana.MemberByTenant[tenants.Bravo]);
    }
}
