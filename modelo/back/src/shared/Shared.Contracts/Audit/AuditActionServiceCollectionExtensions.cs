using Microsoft.Extensions.DependencyInjection;

namespace Shared.Contracts.Audit;

public static class AuditActionServiceCollectionExtensions
{
    /// <summary>
    /// Declara as ações de negócio de um módulo (ADR-020). Chame no <c>ConfigureServices</c> do módulo dono das ações;
    /// quem monta a leitura da trilha recolhe todas as declarações com <c>GetServices&lt;AuditActionDescriptor&gt;()</c>,
    /// sem conhecer nenhum módulo em tempo de compilação.
    /// </summary>
    /// <exception cref="ArgumentException">Código, nome ou categoria vazios.</exception>
    /// <exception cref="InvalidOperationException">
    /// O mesmo código declarado duas vezes com nome ou categoria diferentes. Declaração idêntica repetida é ignorada,
    /// porque um módulo pode ter o <c>ConfigureServices</c> chamado mais de uma vez na composição.
    /// </exception>
    public static IServiceCollection AddAuditActions(
        this IServiceCollection services, IEnumerable<AuditActionDescriptor> actions)
    {
        ArgumentNullException.ThrowIfNull(actions);
        foreach (var action in actions)
        {
            AddAuditAction(services, action);
        }

        return services;
    }

    private static void AddAuditAction(IServiceCollection services, AuditActionDescriptor action)
    {
        if (string.IsNullOrWhiteSpace(action.Code))
            throw new ArgumentException("Código da ação de negócio vazio.", nameof(action));
        if (string.IsNullOrWhiteSpace(action.Name))
            throw new ArgumentException($"Nome da ação de negócio vazio em {action.Code}.", nameof(action));
        if (string.IsNullOrWhiteSpace(action.Category))
            throw new ArgumentException($"Categoria da ação de negócio vazia em {action.Code}.", nameof(action));

        var existing = services.Select(descriptor => descriptor.ImplementationInstance)
            .OfType<AuditActionDescriptor>()
            .FirstOrDefault(declared => declared.Code == action.Code);
        if (existing is not null)
        {
            if (existing != action)
                throw new InvalidOperationException(
                    $"Ação de negócio declarada duas vezes com nome ou categoria diferentes: {action.Code}.");
            return;
        }

        services.AddSingleton(action);
    }
}
