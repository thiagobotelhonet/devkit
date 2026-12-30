using System.Net;
using System.Net.Http.Json;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// Entrada de endpoint de dado de tenant (ADR-016, item 2): o cabeçalho é conferido contra o vínculo ativo antes do caso
/// de uso, que não roda quando a entrada recusa.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantResolutionTests(ApiFactory factory)
{
    [Fact]
    public async Task Tenancy_MissingHeader_Returns400AndTouchesNoTenantRow()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        var before = factory.ProbeExecutionCount();

        using var response = await ana.Client.GetProbeContextAsync(null);

        await ShouldBeRefusedAsync(response, HttpStatusCode.BadRequest, "Tenancy.TenantNotSelected", before);
    }

    [Theory]
    [InlineData("alpha")]
    [InlineData("11222333000181")]
    [InlineData("")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public async Task Value_that_is_not_a_guid_is_not_a_selected_tenant(string value)
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        var before = factory.ProbeExecutionCount();

        using var response = await ana.Client.GetProbeContextAsync(value);

        await ShouldBeRefusedAsync(response, HttpStatusCode.BadRequest, "Tenancy.TenantNotSelected", before);
    }

    [Fact]
    public async Task Tenancy_TenantWithoutActiveMembership_Returns403()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        var before = factory.ProbeExecutionCount();

        using var response = await ana.Client.GetProbeContextAsync(tenants.Bravo.ToString());

        await ShouldBeRefusedAsync(response, HttpStatusCode.Forbidden, "Authorization.ResourceDenied", before);
    }

    [Fact]
    public async Task Tenant_that_does_not_exist_gets_the_same_403()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        var before = factory.ProbeExecutionCount();

        using var response = await ana.Client.GetProbeContextAsync(Guid.CreateVersion7().ToString());

        await ShouldBeRefusedAsync(response, HttpStatusCode.Forbidden, "Authorization.ResourceDenied", before);
    }

    [Fact]
    public async Task Revoked_membership_cannot_select_the_tenant()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        factory.Revoke(ana, tenants.Alpha);
        var before = factory.ProbeExecutionCount();

        using var response = await ana.Client.GetProbeContextAsync(tenants.Alpha.ToString());

        await ShouldBeRefusedAsync(response, HttpStatusCode.Forbidden, "Authorization.ResourceDenied", before);
    }

    [Fact]
    public async Task Active_membership_is_served_in_the_selected_tenant()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);

        using var response = await ana.Client.GetProbeContextAsync(tenants.Bravo.ToString());

        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        var body = await response.Content.ReadFromJsonAsync<ProbeContext>();
        body!.TenantId.ShouldBe(tenants.Bravo);
        body.Origin.ShouldBe("Request");
    }

    /// <summary>O administrador não tem vínculo com tenant: o cabeçalho dele recebe 403, sem exceção por perfil (ADR-016, item 10).</summary>
    [Fact]
    public async Task Tenancy_Administrator_WithTenantHeader_Returns403()
    {
        var tenants = TenancyScenario.NewTenants();
        using var admin = factory.AuthenticatedClient();
        var before = factory.ProbeExecutionCount();

        using var response = await admin.GetProbeContextAsync(tenants.Alpha.ToString());

        await ShouldBeRefusedAsync(response, HttpStatusCode.Forbidden, "Authorization.ResourceDenied", before);
    }

    private async Task ShouldBeRefusedAsync(HttpResponseMessage response, HttpStatusCode status, string code, int executionsBefore)
    {
        response.StatusCode.ShouldBe(status, await response.Content.ReadAsStringAsync());
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe(code);
        factory.ProbeExecutionCount().ShouldBe(executionsBefore, "a recusa vem antes do caso de uso");
    }

    private sealed record ProbeContext(Guid? TenantId, string? Origin);
}
