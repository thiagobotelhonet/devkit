using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// Dado de um tenant não aparece nem é alterado em outro (ADR-016, itens 1 e 6). O host de teste conecta como
/// superusuário, que ignora a RLS: estes testes provam o filtro do EF sozinho. A RLS é provada em
/// <see cref="TenantRowLevelSecurityTests"/>.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantIsolationTests(ApiFactory factory)
{
    [Fact]
    public async Task Tenancy_SelectedTenant_ReadsAndWritesOnlyItsOwnData()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        await CreatedIdAsync(ana.Client, tenants.Alpha, "Pedido 1042");
        await CreatedIdAsync(ana.Client, tenants.Bravo, "Pedido 77");

        var alpha = await NamesAsync(ana.Client, tenants.Alpha);
        var bravo = await NamesAsync(ana.Client, tenants.Bravo);

        alpha.ShouldBe(["Pedido 1042"]);
        bravo.ShouldBe(["Pedido 77"]);
    }

    [Fact]
    public async Task Tenancy_OtherTenantRecordById_Returns404AndChangesNothing()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        var id = await CreatedIdAsync(ana.Client, tenants.Alpha, "Pedido 1042");

        using var read = await ana.Client.GetRecordAsync(tenants.Bravo, id);
        using var rename = await ana.Client.RenameRecordAsync(tenants.Bravo, id, "Pedido do outro tenant");

        read.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        rename.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        using var own = await ana.Client.GetRecordAsync(tenants.Alpha, id);
        own.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await own.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("name").GetString().ShouldBe("Pedido 1042");
    }

    [Fact]
    public async Task Same_name_is_allowed_in_another_tenant_and_refused_in_the_same_one()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha, tenants.Bravo);
        await CreatedIdAsync(ana.Client, tenants.Alpha, "Pedido 1042");

        using var otherTenant = await ana.Client.CreateRecordAsync(tenants.Bravo, "Pedido 1042");
        using var sameTenant = await ana.Client.CreateRecordAsync(tenants.Alpha, "Pedido 1042");

        otherTenant.StatusCode.ShouldBe(HttpStatusCode.Created, await otherTenant.Content.ReadAsStringAsync());
        sameTenant.StatusCode.ShouldBe(HttpStatusCode.Conflict);
    }

    private static async Task<Guid> CreatedIdAsync(HttpClient client, Guid tenant, string name)
    {
        using var response = await client.CreateRecordAsync(tenant, name);
        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<string[]> NamesAsync(HttpClient client, Guid tenant)
    {
        using var response = await client.ListRecordsAsync(tenant);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        return [.. body.GetProperty("records").EnumerateArray().Select(r => r.GetProperty("name").GetString()!)];
    }
}
