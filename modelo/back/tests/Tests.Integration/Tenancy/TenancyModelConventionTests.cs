using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Shared;
using Shared.Data.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// As regras de convenção do ADR-016 sobre um modelo com dado de tenant de verdade, o do módulo de teste: nenhum
/// módulo de produção tem dado de tenant ainda. O modelo inválido fica em <c>TenancyModelRulesTests</c>.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenancyModelConventionTests(ApiFactory factory)
{
    [Fact]
    public Task Tenant_data_module_follows_the_conventions() => factory.WithServiceAsync(sp =>
    {
        var model = sp.GetRequiredService<TenancyProbeDbContext>().Model;

        TenancyModelRules.Violations(model).ShouldBeEmpty();
        model.GetEntityTypes().Count(e => e.GetTenancyClassification() == TenancyClassification.Tenant).ShouldBe(2);
        return Task.FromResult(true);
    });
}
