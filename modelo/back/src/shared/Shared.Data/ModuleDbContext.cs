using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Shared.Kernel.Entities;
using Shared.Data.Outbox;
using Shared.Data.Tenancy;
using Shared.Kernel.Tenancy;

namespace Shared.Data;

/// <summary>
/// DbContext base de cada módulo. Garante: schema próprio, nomes PascalCase, soft delete por filtro global nomeado,
/// tabela Outbox no schema do módulo e convenções de tipos (timestamptz, tamanhos padrão).
/// As convenções vivem em <see cref="ModuleModelConventions"/> para reuso por contextos com outra base (ex.: Identity).
/// </summary>
public abstract class ModuleDbContext(DbContextOptions options) : DbContext(options), IModuleDbContext
{
    public const string SoftDeleteFilterName = ModuleModelConventions.SoftDeleteFilterName;

    /// <summary>Filtro global nomeado de dado de tenant, ao lado do <see cref="SoftDeleteFilterName"/> (ADR-016, item 1).</summary>
    public const string TenantFilterName = "Tenant";

    private static readonly TenantContext Tenant = new();

    /// <summary>
    /// Tenant que o filtro compara, lido a cada consulta. Sem contexto vale <see cref="Guid.Empty"/>, que nunca casa:
    /// nenhuma linha de tenant é lida, como na RLS.
    /// </summary>
    protected Guid CurrentTenantId => Tenant.Id ?? Guid.Empty;

    /// <summary>Nome do schema = nome do módulo (ex.: "Identity").</summary>
    public abstract string Schema { get; }

    /// <summary>Permite ao módulo Audit desligar a auto-auditoria e evitar recursão.</summary>
    public virtual bool AuditChangesEnabled => true;

    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    /// <summary>Nome do módulo a partir do namespace do contexto (<c>Module.X</c> → "X").</summary>
    public static string ResolveModuleName(Type contextType)
    {
        var ns = contextType.Namespace ?? contextType.Name;
        var parts = ns.Split('.');
        return parts.Length > 1 && parts[0] == "Module" ? parts[1] : contextType.Name.Replace("DbContext", string.Empty, StringComparison.Ordinal);
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        ModuleModelConventions.ConfigureConventions(configurationBuilder);
        base.ConfigureConventions(configurationBuilder);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);
        ModuleModelConventions.ConfigureOutbox(modelBuilder);
        base.OnModelCreating(modelBuilder);
        ModuleModelConventions.ConfigureAuditableEntities(modelBuilder);
        ConfigureTenantFilters(modelBuilder);
    }

    /// <summary>
    /// O filtro aponta para a propriedade desta instância, e não para um valor capturado: o EF a parametriza e lê o
    /// tenant a cada consulta. Montá-lo fora do contexto fixaria o tenant do primeiro uso do modelo.
    /// </summary>
    private void ConfigureTenantFilters(ModelBuilder modelBuilder)
    {
        foreach (var entityType in modelBuilder.Model.GetEntityTypes()
            .Where(e => e.BaseType is null && e.GetTenancyClassification() == TenancyClassification.Tenant))
        {
            var entity = Expression.Parameter(entityType.ClrType, "e");
            var tenantColumn = Expression.Property(entity, nameof(ITenantEntity.TenantId));
            var currentTenant = Expression.Property(Expression.Constant(this), nameof(CurrentTenantId));
            modelBuilder.Entity(entityType.ClrType)
                .HasQueryFilter(TenantFilterName, Expression.Lambda(Expression.Equal(tenantColumn, currentTenant), entity));
        }
    }
}

public static class EntityTypeBuilderExtensions
{
    /// <summary>Anotação de propriedade cujo valor nunca deve aparecer na trilha de auditoria (ex.: hash de senha).</summary>
    public const string SensitiveAnnotation = "Shared:Sensitive";
    public const string AuditValueAnnotation = "Shared:AuditValue";

    /// <summary>Anotação com o tamanho do sufixo visível da propriedade que vai para a trilha mascarada.</summary>
    public const string AuditMaskAnnotation = "Shared:AuditMask";

    /// <summary>Anotação de entidade que não gera registro na trilha de auditoria, mesmo com a auditoria do contexto ligada.</summary>
    public const string ExcludedFromAuditAnnotation = "Shared:ExcludedFromAudit";

    /// <summary>
    /// Opt-out por entidade num contexto com <c>AuditChangesEnabled</c> ligado: a gravação dela não vai para nenhuma
    /// trilha. Serve ao dado que, por decisão registrada, não entra em histórico; sem a declaração, toda entidade do
    /// contexto é auditada.
    /// </summary>
    public static EntityTypeBuilder<TEntity> ExcludeFromAudit<TEntity>(this EntityTypeBuilder<TEntity> builder)
        where TEntity : class =>
        builder.HasAnnotation(ExcludedFromAuditAnnotation, true);

    /// <summary>Opt-in de valores não pessoais. Por padrão a auditoria registra o campo sem copiar seu conteúdo.</summary>
    public static PropertyBuilder<TProperty> AuditValue<TProperty>(this PropertyBuilder<TProperty> builder) =>
        builder.HasAnnotation(AuditValueAnnotation, true);

    /// <summary>
    /// Opt-in intermediário entre o padrão (conteúdo destruído) e <see cref="AuditValue{TProperty}"/> (conteúdo
    /// inteiro): a trilha recebe o valor <b>mascarado na gravação</b>, com o começo escondido, e o valor inteiro não é
    /// persistido em lugar nenhum (ADR-020).
    /// </summary>
    /// <param name="builder">A propriedade a mascarar.</param>
    /// <param name="visibleSuffix">Quantos caracteres do fim continuam visíveis.</param>
    /// <remarks>
    /// <b>Não serve a dado de pessoa.</b> Nome e e-mail mascarados continuam sendo dado pessoal, e a trilha é
    /// append-only: o que entra não sai. Campo de pessoa fica no padrão, com o conteúdo destruído e o nome do campo
    /// dizendo que ele mudou. <see cref="Sensitive{TProperty}"/> vence a máscara. O limite do que a máscara garante está
    /// em <see cref="AuditValueMask"/>.
    /// </remarks>
    public static PropertyBuilder<TProperty> AuditMasked<TProperty>(
        this PropertyBuilder<TProperty> builder, int visibleSuffix) =>
        builder.HasAnnotation(AuditMaskAnnotation, visibleSuffix);

    /// <summary>Configuração padrão de uma entidade principal: tabela PascalCase e PK Guid v7 gerada na aplicação.</summary>
    public static EntityTypeBuilder<TEntity> ConfigureBaseEntity<TEntity>(this EntityTypeBuilder<TEntity> builder, string table)
        where TEntity : class, IAuditableEntity
    {
        builder.ToTable(table);
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).ValueGeneratedNever();
        // Vai inteiro para a trilha: é um sinalizador de exclusão lógica, sem nada de pessoal, e destruí-lo faria o
        // histórico esconder o campo que explica por que o registro sumiu da listagem.
        builder.Property(e => e.IsActive).HasDefaultValue(true).AuditValue();
        return builder;
    }

    /// <summary>
    /// Marca a propriedade como sensível: o interceptor de auditoria grava <c>"***"</c> no lugar do valor, mesmo com
    /// <see cref="AuditValue{TProperty}"/> ou <see cref="AuditMasked{TProperty}"/> declarados (ex.: hash de senha).
    /// </summary>
    public static PropertyBuilder<TProperty> Sensitive<TProperty>(this PropertyBuilder<TProperty> builder) =>
        builder.HasAnnotation(SensitiveAnnotation, true);
}
