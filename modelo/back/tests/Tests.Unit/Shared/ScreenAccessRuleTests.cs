using Shared.Contracts.Authorization;
using Shared.Http.Endpoints;
using Shared.Kernel.Tenancy;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// A peça compõe as condições 2, 3 e 4; a condição 1 chega resolvida no contexto do tenant. Qualquer condição falsa
/// devolve <c>false</c>, e nada na resposta distingue qual delas falhou (ADR-021).
/// </summary>
public sealed class ScreenAccessRuleTests
{
    private const string Screen = "sales.orders.list";
    private static readonly Guid Alpha = Guid.NewGuid();
    private static readonly Guid Ana = Guid.NewGuid();

    private static ScreenAccessRule<ReadRequest> ReadRule(ScreenAccess? granted) =>
        new(new StubResolver(granted), Declarations(ScreenAccess.Read), new TenantContext());

    private static ScreenAccessRule<WriteRequest> WriteRule(ScreenAccess? granted) =>
        new(new StubResolver(granted), Declarations(ScreenAccess.Write), new TenantContext());

    [Fact]
    public async Task Without_a_tenant_the_rule_denies()
    {
        // Condição 1: sem tenant resolvido não há vínculo, e a peça não tem o que consultar.
        var allowed = await ReadRule(ScreenAccess.Write).CanUseAsync(CancellationToken.None);

        allowed.ShouldBeFalse();
    }

    [Fact]
    public async Task Without_a_member_the_rule_denies()
    {
        using (TenantContext.Use(Alpha, TenantOrigin.System))
        {
            var allowed = await ReadRule(ScreenAccess.Write).CanUseAsync(CancellationToken.None);

            allowed.ShouldBeFalse();
        }
    }

    [Fact]
    public async Task Module_not_enabled_or_screen_not_granted_denies()
    {
        // O resolvedor devolve null nos dois casos, de propósito: a peça não sabe qual condição falhou.
        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            var allowed = await ReadRule(null).CanUseAsync(CancellationToken.None);

            allowed.ShouldBeFalse();
        }
    }

    [Fact]
    public async Task Read_grant_on_a_write_use_case_denies()
    {
        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            var allowed = await WriteRule(ScreenAccess.Read).CanUseAsync(CancellationToken.None);

            allowed.ShouldBeFalse();
        }
    }

    [Fact]
    public async Task Read_grant_on_a_query_allows()
    {
        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            var allowed = await ReadRule(ScreenAccess.Read).CanUseAsync(CancellationToken.None);

            allowed.ShouldBeTrue();
        }
    }

    [Fact]
    public async Task Write_grant_allows_both()
    {
        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            (await ReadRule(ScreenAccess.Write).CanUseAsync(CancellationToken.None)).ShouldBeTrue();
            (await WriteRule(ScreenAccess.Write).CanUseAsync(CancellationToken.None)).ShouldBeTrue();
        }
    }

    [Fact]
    public async Task The_rule_asks_the_resolver_with_the_tenant_the_member_and_the_declared_screen()
    {
        var resolver = new StubResolver(ScreenAccess.Write);

        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            await new ScreenAccessRule<ReadRequest>(resolver, Declarations(ScreenAccess.Read), new TenantContext())
                .CanUseAsync(CancellationToken.None);
        }

        resolver.Asked.ShouldBe([(Alpha, Ana, Screen)]);
    }

    /// <summary>Caso de uso de módulo de negócio sem declaração é contrato violado, não recusa silenciosa.</summary>
    [Fact]
    public async Task Undeclared_use_case_is_a_violated_contract()
    {
        var rule = new ScreenAccessRule<ReadRequest>(
            new StubResolver(ScreenAccess.Write), new EmptyDeclarations(), new TenantContext());

        using (TenantContext.Use(Alpha, TenantOrigin.Request, Ana))
        {
            await Should.ThrowAsync<InvalidOperationException>(() => rule.CanUseAsync(CancellationToken.None));
        }
    }

    private static StubDeclarations Declarations(ScreenAccess required) => new(required);

    private sealed record ReadRequest;

    private sealed record WriteRequest;

    private sealed class StubDeclarations(ScreenAccess required) : IScreenDeclarations
    {
        public IReadOnlyCollection<ScreenDeclaration> All => [];

        public ScreenDeclaration? For(Type requestType) =>
            new(typeof(object), requestType, Screen, required);
    }

    private sealed class EmptyDeclarations : IScreenDeclarations
    {
        public IReadOnlyCollection<ScreenDeclaration> All => [];

        public ScreenDeclaration? For(Type requestType) => null;
    }

    private sealed class StubResolver(ScreenAccess? granted) : IScreenAccessResolver
    {
        public List<(Guid Tenant, Guid Member, string Screen)> Asked { get; } = [];

        public Task<ScreenAccess?> ResolveAsync(Guid tenantId, Guid memberId, string screenCode, CancellationToken ct)
        {
            Asked.Add((tenantId, memberId, screenCode));
            return Task.FromResult(granted);
        }
    }
}
