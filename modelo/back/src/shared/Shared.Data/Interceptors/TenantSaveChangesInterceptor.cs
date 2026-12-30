using System.Runtime.CompilerServices;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Metadata;
using Shared.Kernel.Tenancy;

namespace Shared.Data.Interceptors;

/// <summary>
/// O tenant de um dado de tenant vem só do contexto (ADR-016, item 1): preenchido na inclusão e imutável depois. Gravar
/// dado de tenant fora de um tenant é contrato violado, nunca gravação com tenant vazio. Roda antes da auditoria.
/// </summary>
public sealed class TenantSaveChangesInterceptor : SaveChangesInterceptor
{
    private static readonly TenantContext Tenant = new();

    /// <summary>A resposta não muda para um mesmo modelo: calculada uma vez por modelo, não a cada gravação.</summary>
    private static readonly ConditionalWeakTable<IModel, StrongBox<bool>> HasTenantData = new();

    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        if (eventData.Context is not null) Apply(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        if (eventData.Context is not null) Apply(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private static void Apply(DbContext db)
    {
        // Um contexto só de dado global não tem o que conferir, e a auditoria logo depois já varre as mudanças.
        var hasTenantData = HasTenantData.GetValue(db.Model,
            model => new(model.GetEntityTypes().Any(e => typeof(ITenantEntity).IsAssignableFrom(e.ClrType))));
        if (!hasTenantData.Value) return;
        db.ChangeTracker.DetectChanges();
        foreach (var entry in db.ChangeTracker.Entries<ITenantEntity>())
        {
            var tenantId = entry.Property(e => e.TenantId);
            switch (entry.State)
            {
                case EntityState.Added:
                    tenantId.CurrentValue = Tenant.Id ?? throw new InvalidOperationException(
                        $"{entry.Metadata.ClrType.Name} é dado de tenant e só pode ser gravado dentro de um tenant (ADR-016).");
                    break;
                case EntityState.Modified when tenantId.IsModified && tenantId.OriginalValue != tenantId.CurrentValue:
                    throw new InvalidOperationException($"O tenant de {entry.Metadata.ClrType.Name} não muda depois de gravado (ADR-016).");
            }
        }
    }
}
