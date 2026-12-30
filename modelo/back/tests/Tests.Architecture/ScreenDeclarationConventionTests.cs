using System.Reflection;
using Shared.Http.Endpoints;
using Shared.WebHost.Modules;
using Shouldly;
using Xunit;

namespace Tests.Architecture;

/// <summary>
/// Toda funcionalidade de módulo de negócio declara a tela do catálogo a que pertence, e nenhuma de módulo de
/// plataforma declara (ADR-021). É o mesmo mecanismo que já
/// guarda a policy obrigatória: a falha aparece na verificação automática e no startup, não em produção.
/// </summary>
public sealed class ScreenDeclarationConventionTests
{
    /// <summary>
    /// Hoje nenhum módulo de produção é de negócio, então este teste não tem o que reprovar: ele é a guarda do
    /// primeiro que nascer. O comportamento da recusa é provado em <c>Tests.Unit</c>, por
    /// <c>ScreenDeclarationRulesTests</c>, com módulos e casos de uso reais.
    /// </summary>
    [Fact]
    public void BusinessModules_UseCases_ShouldDeclareACatalogScreen()
    {
        var offenders = UseCasesOf(ModuleKind.Business)
            .Where(entry => entry.UseCase.GetCustomAttribute<ScreenAttribute>() is null)
            .Select(entry => $"{entry.Module.Name}.{entry.UseCase.Name}")
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToArray();

        offenders.ShouldBeEmpty(
            "Caso de uso de módulo de negócio sem [Screen(\"<código da tela>\")]: " + string.Join(", ", offenders));
    }

    [Fact]
    public void PlatformModules_UseCases_ShouldNotDeclareACatalogScreen()
    {
        var offenders = UseCasesOf(ModuleKind.Platform)
            .Where(entry => entry.UseCase.GetCustomAttribute<ScreenAttribute>() is not null)
            .Select(entry => $"{entry.Module.Name}.{entry.UseCase.Name}")
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToArray();

        offenders.ShouldBeEmpty(
            "Caso de uso de módulo de plataforma declarando tela do catálogo: " + string.Join(", ", offenders)
            + ". Tela é de módulo de negócio; funcionalidade de plataforma usa as policies de plataforma.");
    }

    /// <summary>
    /// O <c>Kind</c> precisa ser um valor do enum. Um <c>(ModuleKind)7</c> por descuido passaria na compilação e
    /// faria a exigência da tela não se aplicar a nenhum dos dois lados.
    /// </summary>
    [Fact]
    public void Modules_ShouldDeclareADefinedKind()
    {
        var offenders = ArchitectureTestData.ModuleInstances
            .Where(module => !Enum.IsDefined(module.Kind))
            .Select(module => $"{module.Name} = {(int)module.Kind}")
            .ToArray();

        offenders.ShouldBeEmpty("Módulo com Kind fora do enum: " + string.Join(", ", offenders));
    }

    /// <summary>
    /// A tela declarada vive no caso de uso, não na policy nem no endpoint: é do caso de uso que a varredura a lê, e
    /// um atributo no lugar errado seria ignorado em silêncio.
    /// </summary>
    [Fact]
    public void Screen_ShouldBeDeclaredOnUseCasesOnly()
    {
        var offenders = ArchitectureTestData.ModuleAssemblies
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => type.GetCustomAttribute<ScreenAttribute>() is not null && !IsUseCase(type))
            .Select(type => type.Name)
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToArray();

        offenders.ShouldBeEmpty(
            "[Screen] fora de um caso de uso, onde a varredura não o lê: " + string.Join(", ", offenders));
    }

    /// <summary>
    /// Declarar a tela não basta: a policy do slice precisa **consultar** a peça que compõe as condições. Sem esta
    /// convenção, um caso de uso de negócio com `[Screen]` e policy que devolve `true` passaria no startup e no teste
    /// de arquitetura, sem nenhuma autorização por tela.
    /// </summary>
    [Fact]
    public void BusinessPolicies_ShouldConsultTheScreenAccessRule()
    {
        var offenders = (
            from entry in UseCasesOf(ModuleKind.Business)
            let request = RequestOf(entry.UseCase)
            where request is not null
            let policy = PolicyOf(entry.Module, request)
            where policy is not null && !ConsultsScreenAccessRule(policy, request)
            select $"{entry.Module.Name}.{policy.Name}")
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToArray();

        offenders.ShouldBeEmpty(
            "Policy de slice de módulo de negócio sem ScreenAccessRule<TRequest> injetada: "
            + string.Join(", ", offenders)
            + ". Declarar a tela não autoriza nada por si: a policy precisa consultar a peça. Regra de acesso própria "
            + "compõe com ela (`await screens.CanUseAsync(ct) && <conferência>`).");
    }

    private static Type? RequestOf(Type useCase) =>
        useCase.GetInterfaces()
            .FirstOrDefault(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IUseCase<,>))
            ?.GenericTypeArguments[0];

    private static Type? PolicyOf(IModule module, Type request)
    {
        var contract = typeof(IAccessPolicy<>).MakeGenericType(request);
        return module.GetType().Assembly.GetTypes()
            .FirstOrDefault(t => t is { IsClass: true, IsAbstract: false } && contract.IsAssignableFrom(t));
    }

    private static bool ConsultsScreenAccessRule(Type policy, Type request)
    {
        var rule = typeof(ScreenAccessRule<>).MakeGenericType(request);
        return policy.GetConstructors()
            .SelectMany(constructor => constructor.GetParameters())
            .Any(parameter => parameter.ParameterType == rule);
    }

    private static IEnumerable<(IModule Module, Type UseCase)> UseCasesOf(ModuleKind kind) =>
        from module in ArchitectureTestData.ModuleInstances
        where module.Kind == kind
        from type in module.GetType().Assembly.GetTypes()
        where IsUseCase(type)
        select (module, type);

    private static bool IsUseCase(Type type) =>
        type is { IsClass: true, IsAbstract: false }
        && type.GetInterfaces().Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IUseCase<,>));
}
