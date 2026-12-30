using Shared.Http.Endpoints;
using Shared.Kernel.Results;
using Shared.Kernel.Tenancy;
using Shouldly;

namespace Tests.Unit.Shared;

public sealed class ConsistencyKeyTenantTests
{
    private static readonly Guid Alpha = Guid.NewGuid();
    private static readonly Guid ResourceId = Guid.NewGuid();

    [Fact]
    public void TenantId_placeholder_needs_no_request_property()
    {
        Should.NotThrow(() =>
            ConsistencyKey.For(typeof(ProbeUseCase), typeof(ProbeRequest), new CommandAttribute("probe:{TenantId}"), "Probe"));
    }

    [Fact]
    public void TenantId_is_resolved_from_the_tenant_context()
    {
        var key = ConsistencyKey.For(typeof(ProbeUseCase), typeof(ProbeRequest), new CommandAttribute("probe:{TenantId}:{ResourceId}"), "Probe");

        using (TenantContext.Use(Alpha, TenantOrigin.Request))
        {
            key.Resolve(new ProbeRequest(ResourceId)).ShouldBe($"probe:{Alpha:D}:{ResourceId:D}");
        }
    }

    [Fact]
    public void Different_tenants_never_share_the_lock()
    {
        var key = ConsistencyKey.For(typeof(ProbeUseCase), typeof(ProbeRequest), new CommandAttribute("probe:{TenantId}"), "Probe");

        string alpha, bravo;
        using (TenantContext.Use(Alpha, TenantOrigin.Request)) alpha = key.Resolve(new ProbeRequest(ResourceId));
        using (TenantContext.Use(Guid.NewGuid(), TenantOrigin.Request)) bravo = key.Resolve(new ProbeRequest(ResourceId));

        alpha.ShouldNotBe(bravo);
    }

    [Fact]
    public void TenantId_without_tenant_context_is_a_violated_contract()
    {
        var key = ConsistencyKey.For(typeof(ProbeUseCase), typeof(ProbeRequest), new CommandAttribute("probe:{TenantId}"), "Probe");

        Should.Throw<InvalidOperationException>(() => key.Resolve(new ProbeRequest(ResourceId)));
    }

    [Fact]
    public void Command_without_key_keeps_the_module_name_even_inside_a_tenant()
    {
        var key = ConsistencyKey.For(typeof(ProbeUseCase), typeof(ProbeRequest), new CommandAttribute(), "Probe");

        using (TenantContext.Use(Alpha, TenantOrigin.Request))
        {
            key.Resolve(new ProbeRequest(ResourceId)).ShouldBe("Probe");
        }
    }

    private sealed record ProbeRequest(Guid ResourceId);

    private sealed class ProbeUseCase : IUseCase<ProbeRequest, string>
    {
        public Task<Result<string>> HandleAsync(ProbeRequest request, CancellationToken cancellationToken) =>
            Task.FromResult<Result<string>>("ok");
    }
}
