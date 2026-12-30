using System.Collections.Concurrent;
using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Shared;
using Serilog.Core;
using Serilog.Events;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// O identificador do tenant aparece nos traces e no log da requisição; nome e e-mail não, e o tenant nunca é rótulo
/// de métrica (ADR-016, item 9). Regressão: a marcação nasce na resolução do tenant e no processador da Outbox.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantTelemetryTests(ApiFactory factory)
{
    [Fact]
    public async Task Request_and_event_delivery_carry_the_tenant_id_and_nothing_personal()
    {
        var tenant = Guid.CreateVersion7();
        var logs = new ConcurrentQueue<LogEvent>();
        // Host próprio em nível Information: o log da requisição sai nesse nível, e o host padrão só registra Warning.
        await using var host = factory.WithWebHostBuilder(b => b
            .UseSetting("Serilog:MinimumLevel:Default", "Information")
            .ConfigureServices(services => services.AddSingleton<ILogEventSink>(new CaptureSink(logs))));
        var subject = "pessoa|" + Guid.NewGuid();
        var userId = await factory.CreateIdentityAsync(subject);
        host.Services.GetRequiredService<ProbeMemberships>().Grant(userId, tenant);
        using var client = host.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate(roles: [], subject: subject));
        using var capture = TelemetryCapture.Start();

        using (var read = await client.GetProbeContextAsync(tenant.ToString()))
            read.StatusCode.ShouldBe(HttpStatusCode.OK);
        using (var created = await client.CreateRecordAsync(tenant, "Pedido 1042"))
            created.StatusCode.ShouldBe(HttpStatusCode.Created);
        await factory.WaitForOutboxAsync(TenancyProbeDbContext.SchemaName);

        var tenantTag = $"tenant.id={tenant:D}";
        capture.Traces.Count(trace => trace == tenantTag).ShouldBeGreaterThanOrEqualTo(3, "requisições e a entrega do evento");
        capture.Traces.ShouldContain("outbox.deliver");
        var everything = string.Join('\n', capture.Traces.Concat(capture.Metrics));
        foreach (var personal in new[] { "Test account", "account@example.test" })
            everything.ShouldNotContain(personal);
        capture.Metrics.ShouldNotContain(metric => metric.Contains(tenant.ToString(), StringComparison.Ordinal));

        var withTenant = logs.Where(log => log.Properties.ContainsKey("TenantId")).ToList();
        withTenant.ShouldNotBeEmpty();
        withTenant.ShouldAllBe(log => log.Properties["TenantId"].ToString().Contains(tenant.ToString(), StringComparison.Ordinal));
    }
}
