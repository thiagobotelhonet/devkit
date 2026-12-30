using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Audit.Domain;
using Module.Audit.Shared;
using Module.Identity.Shared;
using Npgsql;
using Shared.Contracts.Audit;
using Shared.Data.Outbox;
using Shouldly;
using Xunit;

namespace Tests.Integration.Infra;

/// <summary>O que a <see cref="ApiFactory"/> garante às suítes que a usam, inclusive às fábricas derivadas.</summary>
[Collection(ApiCollection.Name)]
public sealed class ApiFactoryTests(ApiFactory factory)
{
    private const string Me = "/api/v1/identity/users/me";

    /// <summary>Padrão de <c>RateLimiting:IngressPermitLimit</c> no <c>IngressRateLimitMiddleware</c>, por IP e por minuto.</summary>
    private const int DefaultIngressPermitLimit = 600;

    [Fact]
    public async Task Shared_host_does_not_apply_the_per_ip_ingress_limit_to_the_suite()
    {
        using var client = factory.CreateClient();

        // No TestServer toda requisição vem do mesmo IP: sem o limite levantado, a de número 601 receberia 429.
        for (var i = 0; i <= DefaultIngressPermitLimit; i++)
        {
            using var response = await client.GetAsync(Me);
            response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized, $"requisição {i + 1}");
        }
    }

    [Fact]
    public async Task WaitForAuditAsync_returns_the_records_the_commands_left_in_the_trail()
    {
        using var client = factory.AuthenticatedClient();
        using var created = await client.PostAsJsonAsync("/api/v1/identity/users",
            new { subject = "factory|" + Guid.NewGuid(), userName = "Pessoa da fábrica", userEmail = "fabrica@example.test" });
        created.StatusCode.ShouldBe(HttpStatusCode.Created);
        var userId = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        using var revoked = await client.PutAsJsonAsync($"/api/v1/identity/users/{userId}/access", new { isActive = true, revokeTokens = true });
        revoked.StatusCode.ShouldBe(HttpStatusCode.OK);

        var records = await factory.WaitForAuditAsync("Identity", "User", record => record.EntityId == "Id=" + userId, count: 2);

        records.Select(record => record.Operation).ShouldBe(["Insert", "Update"], ignoreOrder: true);
        await factory.WaitForOutboxAsync("Identity");
    }

    /// <summary>
    /// Prova a garantia que deixa afirmar a quantidade exata de registros: com os registros já na trilha, a espera só
    /// devolve quando a Outbox do módulo esvazia. Roda numa fábrica isolada e sem processador, para que a fila só esvazie
    /// quando o teste mandar e nada do que ficar nela atrase as esperas da coleção.
    /// </summary>
    [Fact]
    public async Task WaitForAuditAsync_returns_only_once_the_module_outbox_drained()
    {
        await using var isolated = new ApiFactory { OutboxEnabled = false };
        await isolated.InitializeAsync();
        var entityId = "Id=" + Guid.NewGuid();
        await isolated.WithServiceAsync(async sp =>
        {
            var db = sp.GetRequiredService<AuditDbContext>();
            foreach (var operation in new[] { AuditOperations.Insert, AuditOperations.Update })
                db.AuditRecords.Add(AuditRecord.Create(new EntityChanged("Identity", "User", entityId, operation, null, null, null, null, null), DateTimeOffset.UtcNow));
            return await db.SaveChangesAsync();
        });
        // A conta padrão, criada na partida, deixou mensagens na Outbox do Identity; sem processador, elas ficam pendentes.
        var identityOutbox = isolated.Services.GetServices<IOutboxStore>().Single(store => store.Module == "Identity");
        (await identityOutbox.SnapshotAsync(CancellationToken.None)).Pending.ShouldBeGreaterThan(0);

        var wait = isolated.WaitForAuditAsync("Identity", "User", record => record.EntityId == entityId, count: 2);
        // A espera relê a cada 100 ms: em 2 s, ela já viu os dois registros várias vezes.
        (await Task.WhenAny(wait, Task.Delay(TimeSpan.FromSeconds(2)))).ShouldNotBe(wait, "a espera devolveu com mensagem pendente na Outbox do módulo");

        await isolated.WithServiceAsync(sp => sp.GetRequiredService<IdentityDbContext>().OutboxMessages
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ProcessedOn, (DateTimeOffset?)DateTimeOffset.UtcNow)));

        var records = await wait.WaitAsync(TimeSpan.FromSeconds(15));
        records.Select(record => record.Operation).ShouldBe([AuditOperations.Insert, AuditOperations.Update], ignoreOrder: true);
    }

    [Fact]
    public async Task Derived_factory_extends_the_base_configuration_and_releases_its_database()
    {
        string connectionString;
        await using (var derived = new WithoutDefaultAccountFactory { OutboxEnabled = false })
        {
            await derived.InitializeAsync();
            connectionString = derived.ConnectionString;

            derived.DefaultAccountId.ShouldBe(Guid.Empty);
            (await derived.WithServiceAsync(sp => sp.GetRequiredService<IdentityDbContext>().Users.IgnoreQueryFilters().CountAsync())).ShouldBe(0);
            using var client = derived.CreateClient();
            // A base liga o OpenAPI e a derivada desliga: vale a configuração da derivada, aplicada depois.
            (await client.GetAsync("/openapi/v1.json")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        await using var connection = new NpgsqlConnection(new NpgsqlConnectionStringBuilder(connectionString) { Pooling = false, Timeout = 5 }.ConnectionString);
        await Should.ThrowAsync<NpgsqlException>(() => connection.OpenAsync());
    }

    private sealed class WithoutDefaultAccountFactory : ApiFactory
    {
        protected override bool CreatesDefaultAccount => false;

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("OpenApi:Enabled", "false");
        }
    }
}
