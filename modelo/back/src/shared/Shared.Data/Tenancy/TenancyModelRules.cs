using Microsoft.EntityFrameworkCore.Metadata;
using Shared.Kernel.Tenancy;

namespace Shared.Data.Tenancy;

/// <summary>
/// Regras do ADR-016 sobre o modelo EF de um módulo: toda entidade classificada, entidade de tenant com
/// <see cref="ITenantEntity"/>, com o filtro nomeado <c>Tenant</c> e com índice único que inclui <c>TenantId</c>. O
/// filtro só chega à entidade que já está no modelo quando o <c>ModuleDbContext</c> o monta; a regra pega a que entrou
/// depois. Usadas pelos testes de arquitetura e pelo teste do módulo de teste com dado de tenant.
/// </summary>
public static class TenancyModelRules
{
    /// <summary>Uma linha por violação, citando a entidade; lista vazia quando o modelo está conforme.</summary>
    public static IReadOnlyList<string> Violations(IReadOnlyModel model)
    {
        var violations = new List<string>();
        foreach (var entityType in model.GetEntityTypes().Where(e => !e.IsOwned()))
        {
            var name = entityType.ClrType.Name;
            switch (entityType.GetTenancyClassification())
            {
                case null:
                    violations.Add($"{name}: sem IsTenantData() nem IsGlobalData().");
                    break;
                case TenancyClassification.Tenant:
                    if (!typeof(ITenantEntity).IsAssignableFrom(entityType.ClrType))
                        violations.Add($"{name}: dado de tenant sem implementar ITenantEntity.");
                    if (entityType.BaseType is null && entityType.FindDeclaredQueryFilter(ModuleDbContext.TenantFilterName) is null)
                        violations.Add($"{name}: dado de tenant sem o filtro {ModuleDbContext.TenantFilterName}; declare a entidade antes do OnModelCreating do ModuleDbContext.");
                    violations.AddRange(entityType.GetIndexes()
                        .Where(index => index.IsUnique && index.Properties.All(p => p.Name != nameof(ITenantEntity.TenantId)))
                        .Select(index => $"{name}: índice único ({string.Join(", ", index.Properties.Select(p => p.Name))}) sem TenantId."));
                    break;
            }
        }
        return violations;
    }
}
