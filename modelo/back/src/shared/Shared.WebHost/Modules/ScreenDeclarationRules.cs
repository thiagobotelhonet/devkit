using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Authorization;
using Shared.Http.Endpoints;

namespace Shared.WebHost.Modules;

/// <summary>
/// Exige a declaração da tela conforme o tipo do módulo. Mora aqui, e não na varredura de <c>Shared.Http</c>, porque
/// é esta camada que conhece <see cref="IModule"/>: <c>Shared.WebHost</c> referencia <c>Shared.Http</c>, então a
/// dependência contrária seria circular (ADR-021).
/// </summary>
public static class ScreenDeclarationRules
{
    /// <summary>
    /// Confere todos os módulos descobertos contra as telas que a varredura registrou. Chamada depois de todos os
    /// <see cref="IModule.ConfigureServices"/>, porque é quando o registro está completo.
    /// </summary>
    /// <exception cref="InvalidOperationException">Qualquer módulo fora da regra do próprio <see cref="IModule.Kind"/>.</exception>
    public static void VerifyAll(IReadOnlyList<IModule> modules, IServiceCollection services)
    {
        var declarations = services
            .FirstOrDefault(d => d.ServiceType == typeof(IScreenDeclarations))?.ImplementationInstance
            as IScreenDeclarations;

        foreach (var module in modules)
        {
            var assembly = module.GetType().Assembly;
            var useCases = assembly.GetTypes()
                .Where(t => t is { IsClass: true, IsAbstract: false }
                    && t.GetInterfaces().Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IUseCase<,>)))
                .ToArray();
            var ofModule = declarations?.All.Where(d => d.UseCase.Assembly == assembly).ToArray() ?? [];

            Verify(module, useCases, ofModule);
        }
    }

    /// <summary>
    /// Funcionalidade que declara tela sem ninguém para responder o acesso é falha de composição, como policy ausente
    /// (ADR-008) e <c>RequireTenant()</c> sem resolver do vínculo (ADR-016): a API não sobe. Sem nenhuma tela declarada,
    /// como num projeto que ainda não tem módulo de negócio, o resolver não é exigido.
    /// </summary>
    /// <exception cref="InvalidOperationException">Há tela declarada e nenhum <see cref="IScreenAccessResolver"/> registrado.</exception>
    public static void EnsureAccessResolver(IServiceProvider services)
    {
        var declared = services.GetService<IScreenDeclarations>()?.All
            .Select(d => d.UseCase.Name).OrderBy(n => n, StringComparer.Ordinal).ToArray() ?? [];
        if (declared.Length == 0) return;

        if (!services.GetRequiredService<IServiceProviderIsService>().IsService(typeof(IScreenAccessResolver)))
            throw new InvalidOperationException(
                $"Casos de uso com [Screen] sem {nameof(IScreenAccessResolver)} registrado: {string.Join(", ", declared)}. "
                + "O módulo dono do catálogo de telas e das concessões implementa o resolver (ADR-021).");
    }

    /// <summary>
    /// Confere as funcionalidades de um módulo contra o <see cref="IModule.Kind"/> dele.
    /// </summary>
    /// <param name="module">Módulo descoberto.</param>
    /// <param name="useCaseTypes">Casos de uso do assembly do módulo.</param>
    /// <param name="declarations">Telas declaradas na varredura do mesmo assembly.</param>
    /// <exception cref="InvalidOperationException">
    /// Módulo de negócio com funcionalidade sem tela declarada, ou módulo de plataforma com funcionalidade que
    /// declara tela. Falha no startup, não na primeira requisição.
    /// </exception>
    public static void Verify(IModule module, IReadOnlyCollection<Type> useCaseTypes,
        IReadOnlyCollection<ScreenDeclaration> declarations)
    {
        var declared = declarations.Select(d => d.UseCase).ToHashSet();
        var offenders = module.Kind switch
        {
            ModuleKind.Business => useCaseTypes.Where(t => !declared.Contains(t)),
            _ => useCaseTypes.Where(declared.Contains),
        };

        var names = offenders.Select(t => t.Name).OrderBy(n => n, StringComparer.Ordinal).ToArray();
        if (names.Length == 0) return;

        throw new InvalidOperationException(module.Kind is ModuleKind.Business
            ? $"O módulo de negócio {module.Name} tem caso de uso sem a tela do catálogo declarada: {string.Join(", ", names)}. "
              + "Marque cada um com [Screen(\"<código da tela>\")]."
            : $"O módulo de plataforma {module.Name} tem caso de uso que declara tela do catálogo: {string.Join(", ", names)}. "
              + "Tela é de módulo de negócio; funcionalidade de plataforma usa as policies de plataforma.");
    }
}
