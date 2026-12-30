using System.Net;
using Shared.Contracts.Authorization;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>
/// O perfil <c>Administrator</c> não abre tela de módulo de negócio: não existe exceção por perfil na autorização por
/// tela (ADR-021). Sem vínculo com o tenant, a resolução recusa; com vínculo e sem concessão, a tela recusa.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class AdministratorDeniedTests(ApiFactory factory)
{
    [Fact]
    public async Task Administrator_without_membership_cannot_query_or_write_a_business_screen()
    {
        var tenant = TenancyScenario.NewTenants().Alpha;
        using var admin = factory.AuthenticatedClient();
        var before = factory.ScreenProbeExecutionCount();

        using var read = await admin.ReadProbeScreenAsync(tenant);
        using var write = await admin.WriteProbeScreenAsync(tenant, "Pedido do administrador");

        await ShouldBeDeniedAsync(read);
        await ShouldBeDeniedAsync(write);
        factory.ScreenProbeExecutionCount().ShouldBe(before, "a recusa vem antes do caso de uso");
        (await factory.ProbeRecordNamesAsync(tenant)).ShouldBeEmpty();
    }

    /// <summary>O perfil no token não substitui a concessão: com vínculo e sem tela concedida, a recusa é a mesma.</summary>
    [Fact]
    public async Task Administrator_role_does_not_replace_the_screen_grant()
    {
        var tenant = TenancyScenario.NewTenants().Alpha;
        using var ana = await factory.MemberAsync(tenant);
        using var asAdministrator = factory.CreateClient();
        asAdministrator.DefaultRequestHeaders.Authorization =
            new("Bearer", TestToken.Generate(subject: ana.Subject));

        using var response = await asAdministrator.ReadProbeScreenAsync(tenant);

        await ShouldBeDeniedAsync(response);
        factory.GrantScreen(ana, tenant, ScreenAccess.Read);
        using var granted = await asAdministrator.ReadProbeScreenAsync(tenant);
        granted.StatusCode.ShouldBe(HttpStatusCode.OK, await granted.Content.ReadAsStringAsync());
    }

    private static async Task ShouldBeDeniedAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await response.Content.ReadAsStringAsync());
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("Authorization.ResourceDenied");
    }
}
