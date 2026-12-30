using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Module.AuthorizationProbe.UseCases.ReadProbeScreen;
using Module.AuthorizationProbe.UseCases.WriteProbeScreen;
using Shared.Contracts.Authorization;
using Shared.Http.Endpoints;
using Shared.WebHost.Modules;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>
/// A exigência da tela declarada está ligada à subida, e não só implementada: com o host real no ar, a varredura
/// registrou as declarações do módulo de negócio, e a falta de quem responda o acesso impede a subida (ADR-021).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ScreenDeclarationCompositionTests(ApiFactory factory)
{
    [Fact]
    public void The_running_host_registered_the_business_module_declarations()
    {
        var declarations = factory.Services.GetRequiredService<IScreenDeclarations>();

        declarations.For(typeof(ReadProbeScreenRequest)).ShouldNotBeNull().Code.ShouldBe(AuthorizationScenario.ProbeScreen);
        declarations.For(typeof(WriteProbeScreenRequest)).ShouldNotBeNull().Code.ShouldBe(AuthorizationScenario.ProbeScreen);
    }

    /// <summary>O modo exigido é derivado do <c>[Command]</c>, e é no host real que isso precisa valer.</summary>
    [Fact]
    public void The_required_mode_comes_from_the_command_attribute()
    {
        var declarations = factory.Services.GetRequiredService<IScreenDeclarations>();

        declarations.For(typeof(ReadProbeScreenRequest))!.Required.ShouldBe(ScreenAccess.Read);
        declarations.For(typeof(WriteProbeScreenRequest))!.Required.ShouldBe(ScreenAccess.Write);
    }

    /// <summary>
    /// A exigência por tipo de módulo roda sobre os módulos reais do host: o de negócio tem tela em todo caso de uso,
    /// e os de plataforma não têm em nenhum. Se algum violasse, o host não teria subido.
    /// </summary>
    [Fact]
    public void Every_discovered_module_complies_with_its_kind()
    {
        var modules = factory.Services.GetRequiredService<IReadOnlyList<IModule>>();
        var declarations = factory.Services.GetRequiredService<IScreenDeclarations>();

        modules.ShouldContain(m => m.Kind == ModuleKind.Business,
            "Nenhum módulo de negócio no host: a exigência não estaria sendo exercida.");
        foreach (var module in modules)
        {
            Should.NotThrow(() => ScreenDeclarationRules.VerifyAll([module], CollectionWith(declarations)),
                $"O módulo {module.Name} ({module.Kind}) não cumpre a regra do próprio Kind.");
        }
    }

    /// <summary>
    /// Funcionalidade de plataforma não declara tela e continua protegida pelas policies de plataforma: o mecanismo
    /// não mexeu no que já existia.
    /// </summary>
    [Fact]
    public async Task Platform_functionality_is_untouched()
    {
        using var admin = factory.AuthenticatedClient();
        using var allowed = await admin.GetAsync("/api/v1/identity/users");
        allowed.StatusCode.ShouldBe(HttpStatusCode.OK, await allowed.Content.ReadAsStringAsync());

        using var member = await factory.MemberAsync();
        using var denied = await member.Client.GetAsync("/api/v1/identity/users");
        denied.StatusCode.ShouldBe(HttpStatusCode.Forbidden, await denied.Content.ReadAsStringAsync());
    }

    /// <summary>
    /// Declarar a tela não autoriza nada por si: a policy do slice precisa consultar a peça que compõe as condições.
    /// O teste de arquitetura guarda a mesma convenção para os módulos de produção, onde hoje não há módulo de negócio;
    /// aqui ela é exercida de verdade, sobre o módulo de prova do host.
    /// </summary>
    [Fact]
    public void Every_business_policy_consults_the_screen_access_rule()
    {
        var modules = factory.Services.GetRequiredService<IReadOnlyList<IModule>>();
        var declarations = factory.Services.GetRequiredService<IScreenDeclarations>();

        var business = modules.Where(m => m.Kind == ModuleKind.Business).ToArray();
        business.ShouldNotBeEmpty("Nenhum módulo de negócio no host: a convenção não estaria sendo exercida.");

        foreach (var module in business)
        {
            var types = module.GetType().Assembly.GetTypes();
            var declared = declarations.All.Where(d => d.UseCase.Assembly == module.GetType().Assembly).ToArray();
            declared.ShouldNotBeEmpty($"O módulo de negócio {module.Name} não declarou nenhuma tela.");

            foreach (var declaration in declared)
            {
                var contract = typeof(IAccessPolicy<>).MakeGenericType(declaration.Request);
                var policy = types.Single(t => t is { IsClass: true, IsAbstract: false } && contract.IsAssignableFrom(t));
                var rule = typeof(ScreenAccessRule<>).MakeGenericType(declaration.Request);

                policy.GetConstructors().SelectMany(c => c.GetParameters()).Select(p => p.ParameterType)
                    .ShouldContain(rule, $"{policy.Name} declara a tela {declaration.Code} e não consulta ScreenAccessRule.");
            }
        }
    }

    /// <summary>
    /// Tela declarada sem resolver registrado é falha de composição: a API não sobe. Em Development, a validação do
    /// container (<c>ValidateOnBuild</c>) já recusa a <c>ScreenAccessRule</c> sem dependência; fora dele, quem recusa é
    /// <c>ScreenDeclarationRules.EnsureAccessResolver</c>, com a mensagem provada em <c>ScreenDeclarationRulesTests</c>.
    /// O que importa aqui é o efeito: nenhum host sobe sem quem responda o acesso.
    /// </summary>
    [Fact]
    public async Task Screen_declared_without_access_resolver_stops_the_startup()
    {
        await using var withoutResolver = new WithoutScreenResolverApiFactory();
        await withoutResolver.StartDatabaseAsync();

        var error = Should.Throw<Exception>(() => withoutResolver.CreateClient());

        error.ToString().ShouldContain(nameof(IScreenAccessResolver));
    }

    private static ServiceCollection CollectionWith(IScreenDeclarations declarations)
    {
        var services = new ServiceCollection();
        services.AddSingleton(declarations);
        return services;
    }

    private sealed class WithoutScreenResolverApiFactory : ApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureServices(services => services.RemoveAll<IScreenAccessResolver>());
        }
    }
}
