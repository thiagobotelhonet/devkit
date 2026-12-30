using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Shared.Contracts.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// Composição do mecanismo de tenant (ADR-016, item 2): endpoint que exige tenant sem quem confira o
/// vínculo não sobe, e o cabeçalho aparece obrigatório no OpenAPI do endpoint.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenancyCompositionTests(ApiFactory factory)
{
    [Fact]
    public async Task Endpoint_requiring_tenant_without_membership_resolver_stops_the_startup()
    {
        await using var withoutResolver = new WithoutMembershipResolverApiFactory();
        await withoutResolver.StartDatabaseAsync();

        var error = Should.Throw<InvalidOperationException>(() => withoutResolver.CreateClient());

        error.Message.ShouldContain(nameof(ITenantMembershipResolver));
    }

    [Fact]
    public async Task Tenant_header_is_documented_as_required_on_the_endpoint()
    {
        using var document = JsonDocument.Parse(await factory.CreateClient().GetStringAsync("/openapi/v1.json"));
        var operation = document.RootElement.GetProperty("paths").GetProperty(TenancyScenario.ProbeContext).GetProperty("get");

        var header = operation.GetProperty("parameters").EnumerateArray()
            .Single(p => p.GetProperty("name").GetString() == TenancyScenario.Header);
        header.GetProperty("in").GetString().ShouldBe("header");
        header.GetProperty("required").GetBoolean().ShouldBeTrue();
        header.GetProperty("schema").GetProperty("format").GetString().ShouldBe("uuid");
    }

    private sealed class WithoutMembershipResolverApiFactory : ApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureServices(services => services.RemoveAll<ITenantMembershipResolver>());
        }
    }
}
