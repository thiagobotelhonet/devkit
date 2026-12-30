using System.Reflection;
using Module.Audit.Domain;
using Module.Identity.Domain;
using Shared.Contracts.Audit;

namespace Tests.Unit.Audit;

/// <summary>
/// O que os módulos declaram sobre as ações de negócio, como a composição da aplicação recolhe (ADR-020). Serve aos
/// testes que precisam do catálogo montado sem subir o container.
/// </summary>
internal static class DeclaredAuditActions
{
    /// <summary>
    /// Os descritores declarados por cada módulo, na mesma ordem em que a composição os registra. A lista é escrita, e
    /// não descoberta: quem acrescentar um módulo com ação de negócio o acrescenta aqui, e é a comparação com
    /// <see cref="Codes"/> que torna a omissão visível.
    /// </summary>
    public static IReadOnlyList<AuditActionDescriptor> Descriptors { get; } =
    [
        .. IdentityAuditActions.All,
        .. AccessDenialAuditActions.All,
    ];

    /// <summary>O catálogo como a subida da aplicação o monta.</summary>
    public static AuditActionCatalog Catalog { get; } = new(Descriptors);

    /// <summary>
    /// Os códigos de ação declarados, lidos das constantes de texto das classes <c>*AuditActions</c> dos mesmos módulos.
    /// É a leitura independente de <see cref="Descriptors"/>: constante nova que ninguém descreveu aparece aqui e não lá.
    /// </summary>
    public static IReadOnlyList<string> Codes { get; } =
    [
        .. new[]
            {
                typeof(IdentityAuditActions).Assembly,
                typeof(AccessDenialAuditActions).Assembly,
            }
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => type.Name.EndsWith("AuditActions", StringComparison.Ordinal))
            .SelectMany(type => type.GetFields(BindingFlags.Public | BindingFlags.Static))
            .Where(field => field.IsLiteral && field.FieldType == typeof(string))
            .Select(field => (string)field.GetRawConstantValue()!),
    ];
}
