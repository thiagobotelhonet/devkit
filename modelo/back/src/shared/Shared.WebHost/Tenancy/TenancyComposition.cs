using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Tenancy;

namespace Shared.WebHost.Tenancy;

/// <summary>
/// Endpoint que exige tenant sem ninguém para conferir o vínculo é falha de composição, como policy ausente (ADR-008):
/// a API não sobe. Projeto sem endpoint de tenant, como o que ainda não tem módulo com dado de tenant, não precisa de resolver
/// (ADR-016, item 2).
/// </summary>
internal static class TenancyComposition
{
    public static void EnsureMembershipResolver(IEndpointRouteBuilder endpoints)
    {
        var tenantEndpoints = endpoints.DataSources
            .SelectMany(source => source.Endpoints)
            .Where(endpoint => endpoint.Metadata.GetMetadata<TenantRequiredMetadata>() is not null)
            .Select(endpoint => endpoint.DisplayName)
            .ToList();
        if (tenantEndpoints.Count == 0) return;

        var registered = endpoints.ServiceProvider.GetRequiredService<IServiceProviderIsService>();
        if (!registered.IsService(typeof(ITenantMembershipResolver)))
            throw new InvalidOperationException(
                $"Endpoints com RequireTenant() sem {nameof(ITenantMembershipResolver)} registrado: {string.Join(", ", tenantEndpoints)}.");
    }
}
