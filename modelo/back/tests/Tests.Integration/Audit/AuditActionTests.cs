using System.Net;
using System.Net.Http.Json;
using System.Reflection;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Module.Audit.Domain;
using Module.Identity.Domain;
using Shared.Contracts.Audit;
using Shared.WebHost.Modules;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Audit;

/// <summary>
/// Ação de negócio na trilha (ADR-020), com PostgreSQL real: o caso de uso declara a ação, o interceptor a copia para o
/// evento, o <c>Module.Audit</c> grava o código e a leitura resolve nome e categoria pelo catálogo montado na composição.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class AuditActionTests(ApiFactory factory)
{
    [Fact]
    public async Task Registering_a_user_records_the_declared_action_without_detail()
    {
        using var client = factory.AuthenticatedClient();
        var userId = await RegisterAsync(client);

        var record = (await factory.WaitForAuditAsync("Identity", "User", r => r.EntityId == "Id=" + userId)).ShouldHaveSingleItem();

        record.ActionCode.ShouldBe(IdentityAuditActions.UserRegistered);
        // O alvo é uma pessoa: o detalhe não pode levar dado dela, e a ação não tem detalhe.
        record.ActionDetail.ShouldBeNull();
        record.AffectedScopeId.ShouldBeNull();
        record.UserId.ShouldBe(factory.DefaultAccountId);
    }

    [Fact]
    public async Task Deactivating_and_reactivating_are_two_different_actions_on_the_same_column()
    {
        using var client = factory.AuthenticatedClient();
        var userId = await RegisterAsync(client);
        await factory.WaitForAuditAsync("Identity", "User", r => r.EntityId == "Id=" + userId);

        (await client.PutAsJsonAsync($"/api/v1/identity/users/{userId}/access", new { isActive = false, revokeTokens = false }))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await client.PutAsJsonAsync($"/api/v1/identity/users/{userId}/access", new { isActive = true, revokeTokens = false }))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await client.PutAsJsonAsync($"/api/v1/identity/users/{userId}/access", new { isActive = true, revokeTokens = true }))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

        var records = await factory.WaitForAuditAsync("Identity", "User",
            r => r.EntityId == "Id=" + userId && r.Operation == AuditOperations.Update, count: 3);
        records.OrderBy(r => r.OccurredOn).Select(r => r.ActionCode).ShouldBe(
        [
            IdentityAuditActions.UserDeactivated,
            IdentityAuditActions.UserReactivated,
            IdentityAuditActions.UserSessionsRevoked,
        ]);
    }

    [Fact]
    public async Task The_list_filters_by_action_and_category_and_resolves_the_names()
    {
        using var client = factory.AuthenticatedClient();
        var userId = await RegisterAsync(client);
        await factory.WaitForAuditAsync("Identity", "User", r => r.EntityId == "Id=" + userId);
        var entity = "entityId=" + Uri.EscapeDataString("Id=" + userId);

        var byAction = await ListAsync(client, $"{entity}&actionCode={IdentityAuditActions.UserRegistered}");
        var item = byAction.GetProperty("items").EnumerateArray().ShouldHaveSingleItem();
        item.GetProperty("actionCode").GetString().ShouldBe(IdentityAuditActions.UserRegistered);
        item.GetProperty("actionName").GetString().ShouldBe("Usuário vinculado");
        item.GetProperty("actionCategory").GetString().ShouldBe(nameof(AuditActionCategory.Users));
        item.GetProperty("actionCategoryName").GetString().ShouldBe("Usuários");

        (await ListAsync(client, $"{entity}&actionCategory=Users")).GetProperty("total").GetInt64().ShouldBe(1);
        (await ListAsync(client, $"{entity}&actionCategory=Security")).GetProperty("total").GetInt64().ShouldBe(0);
        (await ListAsync(client, $"{entity}&actionCode={IdentityAuditActions.UserDeactivated}")).GetProperty("total").GetInt64().ShouldBe(0);

        var id = item.GetProperty("id").GetGuid();
        var detail = await client.GetFromJsonAsync<JsonElement>($"/api/v1/audit/records/{id}");
        detail.GetProperty("actionName").GetString().ShouldBe("Usuário vinculado");
        detail.GetProperty("actionCategoryName").GetString().ShouldBe("Usuários");
        // Campo nulo não é serializado: ausente ou nulo, o detalhe não tem conteúdo.
        (detail.TryGetProperty("actionDetail", out var actionDetail) && actionDetail.ValueKind != JsonValueKind.Null).ShouldBeFalse();
    }

    /// <summary>Código desconhecido é recusado em vez de devolver página vazia, lida como "não aconteceu nada".</summary>
    [Fact]
    public async Task An_unknown_action_code_is_a_validation_error()
    {
        using var client = factory.AuthenticatedClient();

        using var response = await client.GetAsync("/api/v1/audit/records?actionCode=probe.unknown");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await TestProblemDetails.ReadAsync(response)).Errors.ShouldNotBeNull().Keys.ShouldBe(["ActionCode"]);
    }

    /// <summary>
    /// A composição recolhe o que cada módulo declarou: módulo que esqueça <c>AddAuditActions</c> passaria no teste de
    /// unidade, que monta o catálogo à mão, e reprova aqui. O que os módulos declaram é lido do <c>All</c> de cada
    /// classe <c>*AuditActions</c> dos módulos descobertos, como a composição os encontra, para o módulo novo entrar sem
    /// mexer neste teste.
    /// </summary>
    [Fact]
    public async Task The_catalog_of_the_host_has_the_actions_every_module_declared()
    {
        var codes = await factory.WithServiceAsync(sp => Task.FromResult(sp.GetRequiredService<AuditActionCatalog>().Codes.ToList()));
        var declared = ModuleDiscovery.Discover()
            .Select(module => module.GetType().Assembly)
            .Distinct()
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => type.Name.EndsWith("AuditActions", StringComparison.Ordinal))
            .Select(type => type.GetProperty("All", BindingFlags.Public | BindingFlags.Static)?.GetValue(null))
            .OfType<IReadOnlyList<AuditActionDescriptor>>()
            .SelectMany(all => all.Select(action => action.Code))
            .ToList();

        codes.ShouldContain(IdentityAuditActions.UserRegistered);
        codes.ShouldContain(IdentityAuditActions.FirstAdministratorLinked);
        codes.ShouldContain(AccessDenialAuditActions.AccessDenied);
        codes.Order(StringComparer.Ordinal).ShouldBe(declared.Order(StringComparer.Ordinal));
    }

    private static async Task<Guid> RegisterAsync(HttpClient client)
    {
        using var response = await client.PostAsJsonAsync("/api/v1/identity/users",
            new { subject = "action|" + Guid.NewGuid(), userName = "Pessoa com ação", userEmail = "acao@example.test" });
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task<JsonElement> ListAsync(HttpClient client, string query)
    {
        using var response = await client.GetAsync($"/api/v1/audit/records?{query}");
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }
}
