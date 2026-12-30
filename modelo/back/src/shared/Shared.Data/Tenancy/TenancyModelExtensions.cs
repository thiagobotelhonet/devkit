using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Shared.Kernel.Tenancy;

namespace Shared.Data.Tenancy;

/// <summary>Classificação de uma tabela (ADR-016, item 1).</summary>
public enum TenancyClassification
{
    /// <summary>Dado de um tenant: coluna <c>TenantId</c>, filtro global <c>Tenant</c> e RLS.</summary>
    Tenant,

    /// <summary>Dado global: sem <c>TenantId</c>, protegido pela policy do caso de uso.</summary>
    Global,
}

/// <summary>
/// Declaração obrigatória, na configuração EF de cada entidade, de que ela é dado de tenant ou dado global. Esquecer a
/// declaração reprova o teste de arquitetura: classificar pela presença da propriedade <c>TenantId</c> tornaria a
/// tabela global em silêncio.
/// </summary>
public static class TenancyModelExtensions
{
    public const string ClassificationAnnotation = "Shared:Tenancy";

    /// <summary>
    /// Dado de tenant: <c>TenantId</c> obrigatório e indexado, preenchido pelo interceptor; o filtro global nomeado
    /// <c>Tenant</c> é acrescentado pelo <see cref="ModuleDbContext"/>, e a migração aplica a RLS com
    /// <c>EnableTenantRowLevelSecurity</c>. Índice único da entidade precisa incluir <c>TenantId</c>.
    /// </summary>
    public static EntityTypeBuilder<TEntity> IsTenantData<TEntity>(this EntityTypeBuilder<TEntity> builder)
        where TEntity : class, ITenantEntity
    {
        builder.HasAnnotation(ClassificationAnnotation, TenancyClassification.Tenant.ToString());
        builder.Property(e => e.TenantId).IsRequired();
        builder.HasIndex(e => e.TenantId);
        return builder;
    }

    /// <summary>Dado global: sem <c>TenantId</c>; leitura e escrita protegidas pela policy do caso de uso.</summary>
    public static EntityTypeBuilder IsGlobalData(this EntityTypeBuilder builder)
    {
        builder.HasAnnotation(ClassificationAnnotation, TenancyClassification.Global.ToString());
        return builder;
    }

    /// <summary>Classificação declarada, ou <c>null</c> quando a entidade não foi classificada.</summary>
    public static TenancyClassification? GetTenancyClassification(this IReadOnlyEntityType entityType) =>
        entityType.GetRootType().FindAnnotation(ClassificationAnnotation)?.Value is string value
            && Enum.TryParse<TenancyClassification>(value, out var classification)
                ? classification
                : null;
}
