using Microsoft.Extensions.DependencyInjection;
using Module.ModuleName.Shared;
using Shared.Http.Endpoints;
using Shared.WebHost.Modules;
using Shouldly;

namespace Tests.Unit.ModuleName;

public sealed class ModuleNameModuleTests
{
    [Fact]
    public void Module_name_is_the_schema_name() =>
        new ModuleNameModule().Name.ShouldBe(ModuleNameDbContext.SchemaName);

    /// <summary>
    /// A conferência que a subida faz, sem subir a API: cada caso de uso com exatamente uma policy e chave de
    /// <c>[Command]</c> resolvível (DB-API-08, DB-API-09), e a tela declarada conforme o <c>Kind</c> do módulo (DB-API-21).
    /// </summary>
    [Fact]
    public void Use_cases_compose_as_the_startup_requires()
    {
        var module = new ModuleNameModule();
        var assembly = typeof(ModuleNameModule).Assembly;
        var declarations = new ServiceCollection()
            .AddUseCasesFromAssembly(assembly, ModuleNameTelemetry.Instance)
            .BuildServiceProvider()
            .GetRequiredService<IScreenDeclarations>();
        var useCases = assembly.GetTypes()
            .Where(type => type is { IsClass: true, IsAbstract: false } && type.GetInterfaces()
                .Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IUseCase<,>)))
            .ToArray();

        Should.NotThrow(() => ScreenDeclarationRules.Verify(module, useCases,
            declarations.All.Where(declaration => declaration.UseCase.Assembly == assembly).ToArray()));
    }
}
