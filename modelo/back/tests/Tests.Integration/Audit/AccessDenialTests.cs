using System.Diagnostics.CodeAnalysis;
using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Audit.Domain;
using Module.Audit.Shared;
using Shared.Contracts.Audit;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Audit;

/// <summary>
/// Acesso negado na trilha (ADR-020): a recusa da policy de administração por falta do perfil vira o registro
/// <c>audit.access-denied</c>, com a conta, a ação tentada e o nome dela, e nada da requisição; no máximo um por conta e
/// ação a cada minuto; e a resposta é a mesma com ou sem registro.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class AccessDenialTests(ApiFactory factory)
{
    [Fact]
    public async Task A_denial_by_missing_role_is_recorded_with_the_account_and_the_action_name()
    {
        var (userId, client) = await UserWithoutAdministrationAsync();
        using (client)
        {
            using var response = await client.GetAsync("/api/v1/audit/records?module=Identity");
            response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        }

        var record = (await DenialsAsync(userId, "ListAuditRecords")).ShouldHaveSingleItem();
        record.Module.ShouldBe(AuditRecord.ModuleName);
        record.ActionCode.ShouldBe(AccessDenialAuditActions.AccessDenied);
        record.ActionDetail.ShouldBe("Listar registros de auditoria");
        record.Operation.ShouldBe(AuditOperations.Insert);
        // Nada da requisição: nem rota, nem query, nem corpo.
        record.PreviousData.ShouldBeNull();
        record.NewData.ShouldBeNull();
        record.EntityId.ShouldNotContain("module");
    }

    [Fact]
    public async Task Repeated_denials_within_a_minute_are_recorded_once()
    {
        var (userId, client) = await UserWithoutAdministrationAsync();
        using (client)
        {
            for (var attempt = 0; attempt < 3; attempt++)
            {
                using var response = await client.GetAsync("/api/v1/identity/users");
                response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
            }
        }

        (await DenialsAsync(userId, "ListUsers")).Count.ShouldBe(1);
    }

    /// <summary>
    /// Sem token, a recusa é 401 e sai antes, na autenticação: não há conta a registrar. Também não registra a recusa
    /// de quem tem o perfil: a decisão da <c>IAccessPolicy</c> sai depois, como 403 de recurso, e não passa por aqui.
    /// </summary>
    [Fact]
    public async Task Anonymous_requests_are_not_recorded()
    {
        var before = await AllDenialsCountAsync();

        using var anonymous = factory.CreateClient();
        using var response = await anonymous.GetAsync("/api/v1/audit/records");

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await AllDenialsCountAsync()).ShouldBe(before);
    }

    /// <summary>
    /// Todo endpoint da policy de administração declara nome estável e nome em português da ação: sem eles, o acesso
    /// negado mostraria só o nome genérico. Os metadados só existem no host montado, inclusive a policy posta no grupo
    /// de rotas, por isso o teste percorre o <see cref="EndpointDataSource"/> em vez do código-fonte.
    /// </summary>
    [Fact]
    public void Every_administration_endpoint_declares_its_name_and_its_action_name()
    {
        _ = factory.CreateClient();
        var endpoints = factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .Where(endpoint => endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Any(data => data.Policy == Policies.Administration))
            .ToList();

        endpoints.ShouldNotBeEmpty();
        endpoints
            .Where(endpoint => endpoint.Metadata.GetMetadata<IEndpointNameMetadata>() is null
                || endpoint.Metadata.GetMetadata<ActionNameMetadata>() is null)
            .Select(endpoint => endpoint.DisplayName)
            .ToList()
            .ShouldBeEmpty("Endpoint administrativo sem WithName ou sem WithActionName");
    }

    [Fact]
    public void Action_names_are_unique()
    {
        _ = factory.CreateClient();
        factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .Select(endpoint => endpoint.Metadata.GetMetadata<ActionNameMetadata>()?.Name)
            .Where(name => name is not null)
            .GroupBy(name => name).Where(group => group.Count() > 1).Select(group => group.Key).ToList()
            .ShouldBeEmpty();
    }

    [SuppressMessage("Reliability", "CA2000", Justification = "O chamador descarta o cliente.")]
    private async Task<(Guid UserId, HttpClient Client)> UserWithoutAdministrationAsync()
    {
        var subject = "denied|" + Guid.NewGuid();
        var userId = await factory.CreateIdentityAsync(subject);
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate(DefaultRoles.User, subject: subject));
        return (userId, client);
    }

    private Task<List<AuditRecord>> DenialsAsync(Guid userId, string action) =>
        factory.WithServiceAsync(sp => sp.GetRequiredService<AuditDbContext>().AuditRecords.AsNoTracking()
            .Where(r => r.UserId == userId && r.EntityName == AuditRecord.AccessDenialEntityName
                && r.EntityId == AuditRecord.AccessDenialEntityId(action))
            .ToListAsync());

    private Task<int> AllDenialsCountAsync() =>
        factory.WithServiceAsync(sp => sp.GetRequiredService<AuditDbContext>().AuditRecords.AsNoTracking()
            .CountAsync(r => r.ActionCode == AccessDenialAuditActions.AccessDenied));
}
