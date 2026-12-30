using Shared.Kernel.Tenancy;
using Shouldly;

namespace Tests.Unit.Shared;

public sealed class TenantContextTests
{
    private static readonly Guid Alpha = Guid.NewGuid();
    private static readonly Guid Bravo = Guid.NewGuid();

    [Fact]
    public void Without_scope_there_is_no_tenant()
    {
        var current = new TenantContext();

        current.Id.ShouldBeNull();
        current.Origin.ShouldBeNull();
    }

    [Fact]
    public void Scope_sets_tenant_and_origin_until_disposed()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.Request))
        {
            current.Id.ShouldBe(Alpha);
            current.Origin.ShouldBe(TenantOrigin.Request);
        }

        current.Id.ShouldBeNull();
        current.Origin.ShouldBeNull();
    }

    [Fact]
    public void Nested_scope_restores_the_outer_tenant()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.Request))
        {
            using (TenantContext.Use(Bravo, TenantOrigin.System))
            {
                current.Id.ShouldBe(Bravo);
                current.Origin.ShouldBe(TenantOrigin.System);
            }

            current.Id.ShouldBe(Alpha);
            current.Origin.ShouldBe(TenantOrigin.Request);
        }
    }

    [Fact]
    public async Task Tenant_flows_into_awaited_work()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.Request))
        {
            await Task.Yield();
            var seen = await Task.Run(() => current.Id);

            seen.ShouldBe(Alpha);
        }
    }

    [Fact]
    public async Task Parallel_flows_do_not_see_each_other()
    {
        var current = new TenantContext();
        var start = new TaskCompletionSource();

        async Task<Guid?> RunIn(Guid tenant)
        {
            using (TenantContext.Use(tenant, TenantOrigin.Request))
            {
                await start.Task;
                await Task.Yield();
                return current.Id;
            }
        }

        var alpha = RunIn(Alpha);
        var bravo = RunIn(Bravo);
        start.SetResult();

        (await alpha).ShouldBe(Alpha);
        (await bravo).ShouldBe(Bravo);
        current.Id.ShouldBeNull();
    }

    [Fact]
    public void Empty_tenant_is_a_violated_contract() =>
        Should.Throw<ArgumentException>(() => TenantContext.Use(Guid.Empty, TenantOrigin.Request));

    // O membro do tenant entra no mesmo escopo, resolvido junto do vínculo, para quem concede acesso dentro do tenant
    // não precisar de consulta adicional.

    [Fact]
    public void Scope_sets_the_member_until_disposed()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            current.MemberId.ShouldBe(Ana);
        }

        current.MemberId.ShouldBeNull();
    }

    [Fact]
    public void Nested_scope_restores_the_outer_member()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            using (TenantContext.Use(Alpha, TenantOrigin.Request, Bruno))
            {
                current.MemberId.ShouldBe(Bruno);
            }

            current.MemberId.ShouldBe(Ana);
        }
    }

    /// <summary>Entrega de evento e rotina não têm pessoa: sem membro, a autorização por tela não se aplica.</summary>
    [Fact]
    public void System_origin_has_no_member()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.System))
        {
            current.Id.ShouldBe(Alpha);
            current.MemberId.ShouldBeNull();
        }
    }

    [Fact]
    public async Task Member_flows_into_awaited_work()
    {
        var current = new TenantContext();

        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            await Task.Yield();
            var seen = await Task.Run(() => current.MemberId);

            seen.ShouldBe(Ana);
        }
    }

    private static readonly Guid Ana = Guid.NewGuid();
    private static readonly Guid Bruno = Guid.NewGuid();
}
