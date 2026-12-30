using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Shared.Contracts.Authorization;
using Shared.Http.Endpoints;
using Shared.Kernel.Results;
using Shared.WebHost.Modules;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Quem **exige** a declaração é a descoberta de módulos, não a varredura: <c>Shared.WebHost</c> referencia
/// <c>Shared.Http</c>, então a varredura não pode conhecer <c>IModule</c> (ADR-021).
/// Módulo de negócio sem tela e módulo de plataforma com tela derrubam a composição.
/// </summary>
public sealed class ScreenDeclarationRulesTests
{
    private static ScreenDeclaration Declaration(Type useCase, Type request) =>
        new(useCase, request, "sales.orders.list", ScreenAccess.Read);

    [Fact]
    public void Business_use_case_without_a_screen_fails_at_composition()
    {
        var error = Should.Throw<InvalidOperationException>(() => ScreenDeclarationRules.Verify(
            new BusinessModuleStub(), [typeof(UndeclaredUseCase)], []));

        error.Message.ShouldContain(nameof(UndeclaredUseCase));
        error.Message.ShouldContain("tela do catálogo");
    }

    [Fact]
    public void Business_use_case_with_a_screen_passes()
    {
        Should.NotThrow(() => ScreenDeclarationRules.Verify(
            new BusinessModuleStub(), [typeof(DeclaredUseCase)],
            [Declaration(typeof(DeclaredUseCase), typeof(DeclaredRequest))]));
    }

    [Fact]
    public void Platform_use_case_with_a_screen_fails_at_composition()
    {
        var error = Should.Throw<InvalidOperationException>(() => ScreenDeclarationRules.Verify(
            new PlatformModuleStub(), [typeof(DeclaredUseCase)],
            [Declaration(typeof(DeclaredUseCase), typeof(DeclaredRequest))]));

        error.Message.ShouldContain(nameof(DeclaredUseCase));
        error.Message.ShouldContain("plataforma");
    }

    [Fact]
    public void Platform_use_case_without_a_screen_passes()
    {
        Should.NotThrow(() => ScreenDeclarationRules.Verify(
            new PlatformModuleStub(), [typeof(UndeclaredUseCase)], []));
    }

    /// <summary>A mensagem nomeia o módulo, para quem lê o log do startup saber onde mexer.</summary>
    [Fact]
    public void Failure_names_the_module()
    {
        var error = Should.Throw<InvalidOperationException>(() => ScreenDeclarationRules.Verify(
            new BusinessModuleStub(), [typeof(UndeclaredUseCase)], []));

        error.Message.ShouldContain("BusinessProbe");
    }

    /// <summary>Tela declarada sem quem responda o acesso não sobe, e a mensagem nomeia o caso de uso.</summary>
    [Fact]
    public void Declared_screen_without_access_resolver_fails_at_startup()
    {
        var services = new ServiceCollection()
            .AddSingleton<IScreenDeclarations>(new DeclarationsStub(Declaration(typeof(DeclaredUseCase), typeof(DeclaredRequest))))
            .BuildServiceProvider();

        var error = Should.Throw<InvalidOperationException>(() => ScreenDeclarationRules.EnsureAccessResolver(services));

        error.Message.ShouldContain(nameof(IScreenAccessResolver));
        error.Message.ShouldContain(nameof(DeclaredUseCase));
    }

    [Fact]
    public void Declared_screen_with_access_resolver_passes()
    {
        var services = new ServiceCollection()
            .AddSingleton<IScreenDeclarations>(new DeclarationsStub(Declaration(typeof(DeclaredUseCase), typeof(DeclaredRequest))))
            .AddSingleton<IScreenAccessResolver, ResolverStub>()
            .BuildServiceProvider();

        Should.NotThrow(() => ScreenDeclarationRules.EnsureAccessResolver(services));
    }

    /// <summary>Sem nenhuma tela declarada, como o Devkit Produto sem módulo de negócio, o resolver não é exigido.</summary>
    [Fact]
    public void Without_declared_screens_the_resolver_is_not_required()
    {
        var empty = new ServiceCollection().AddSingleton<IScreenDeclarations>(new DeclarationsStub()).BuildServiceProvider();
        var none = new ServiceCollection().BuildServiceProvider();

        Should.NotThrow(() => ScreenDeclarationRules.EnsureAccessResolver(empty));
        Should.NotThrow(() => ScreenDeclarationRules.EnsureAccessResolver(none));
    }

    private sealed class DeclarationsStub(params ScreenDeclaration[] declarations) : IScreenDeclarations
    {
        public IReadOnlyCollection<ScreenDeclaration> All => declarations;

        public ScreenDeclaration? For(Type requestType) => declarations.FirstOrDefault(d => d.Request == requestType);
    }

    private sealed class ResolverStub : IScreenAccessResolver
    {
        public Task<ScreenAccess?> ResolveAsync(Guid tenantId, Guid memberId, string screenCode, CancellationToken ct) =>
            Task.FromResult<ScreenAccess?>(null);
    }

    private sealed record DeclaredRequest;

    private sealed record UndeclaredRequest;

    [Screen("sales.orders.list")]
    private sealed class DeclaredUseCase : IUseCase<DeclaredRequest, string>
    {
        public Task<Result<string>> HandleAsync(DeclaredRequest request, CancellationToken ct) =>
            Task.FromResult<Result<string>>("ok");
    }

    private sealed class UndeclaredUseCase : IUseCase<UndeclaredRequest, string>
    {
        public Task<Result<string>> HandleAsync(UndeclaredRequest request, CancellationToken ct) =>
            Task.FromResult<Result<string>>("ok");
    }

    private sealed class BusinessModuleStub : ModuleStub
    {
        public override string Name => "BusinessProbe";
        public override ModuleKind Kind => ModuleKind.Business;
    }

    private sealed class PlatformModuleStub : ModuleStub
    {
        public override string Name => "PlatformProbe";
        public override ModuleKind Kind => ModuleKind.Platform;
    }

    private abstract class ModuleStub : IModule
    {
        public abstract string Name { get; }

        public abstract ModuleKind Kind { get; }

        public string RoutePrefix => "stub";

        public string Description => "Módulo de teste da exigência da tela declarada.";

        public void ConfigureServices(IHostApplicationBuilder builder)
        {
        }

        public void MapEndpoints(IEndpointRouteBuilder endpoints)
        {
        }
    }
}
