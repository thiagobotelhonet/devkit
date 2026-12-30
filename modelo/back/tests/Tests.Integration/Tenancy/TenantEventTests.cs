using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Shared;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// O tenant viaja no envelope da Outbox, e o consumidor grava o efeito no tenant de origem (ADR-016, item 8).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantEventTests(ApiFactory factory)
{
    [Fact]
    public async Task Tenancy_EventHandler_WritesInOriginTenant()
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);
        using var created = await ana.Client.CreateRecordAsync(tenants.Alpha, "Pedido 1042");
        created.StatusCode.ShouldBe(HttpStatusCode.Created, await created.Content.ReadAsStringAsync());
        var recordId = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        await factory.WaitForOutboxAsync(TenancyProbeDbContext.SchemaName);

        var (messageTenant, echoTenant) = await factory.WithServiceAsync(async sp =>
        {
            var db = sp.GetRequiredService<TenancyProbeDbContext>();
            var message = (await db.OutboxMessages.AsNoTracking()
                    .Where(m => m.Type == "tenancy-probe.record-created.v1").Select(m => new { m.Payload, m.TenantId }).ToListAsync())
                .Single(m => m.Payload.Contains(recordId.ToString(), StringComparison.OrdinalIgnoreCase)).TenantId;
            var echo = await db.Echoes.IgnoreQueryFilters().AsNoTracking()
                .Where(e => e.ProbeRecordId == recordId).Select(e => (Guid?)e.TenantId).SingleOrDefaultAsync();
            return (message, echo);
        });
        messageTenant.ShouldBe(tenants.Alpha);
        echoTenant.ShouldBe(tenants.Alpha);
    }
}
