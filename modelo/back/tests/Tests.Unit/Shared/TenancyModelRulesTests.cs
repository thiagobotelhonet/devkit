using Microsoft.EntityFrameworkCore;
using Shared.Data;
using Shared.Data.Tenancy;
using Shared.Kernel.Tenancy;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>As regras do ADR-016 reprovam o modelo inválido; o modelo válido está em Tests.Integration.</summary>
public sealed class TenancyModelRulesTests
{
    [Fact]
    public void Invalid_model_is_reported_entity_by_entity()
    {
        using var db = new InvalidModelContext();

        var violations = TenancyModelRules.Violations(db.Model);

        violations.ShouldContain(v => v.StartsWith("Unclassified:", StringComparison.Ordinal));
        violations.ShouldContain(v => v.StartsWith("TenantWithoutInterface:", StringComparison.Ordinal) && v.Contains("ITenantEntity"));
        violations.ShouldContain(v => v.StartsWith("TenantWithGlobalIndex:", StringComparison.Ordinal) && v.Contains("(Name)"));
        violations.ShouldContain(v => v.StartsWith("TenantWithoutFilter:", StringComparison.Ordinal) && v.Contains("filtro"));
        violations.ShouldNotContain(v => v.StartsWith("ValidTenant:", StringComparison.Ordinal));
        violations.ShouldNotContain(v => v.StartsWith("ValidGlobal:", StringComparison.Ordinal));
    }

    private sealed class InvalidModelContext : DbContext
    {
        protected override void OnConfiguring(DbContextOptionsBuilder options) => options.UseNpgsql("Host=localhost;Database=model_only");

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<Unclassified>();
            modelBuilder.Entity<TenantWithoutInterface>().HasAnnotation(TenancyModelExtensions.ClassificationAnnotation, nameof(TenancyClassification.Tenant));
            modelBuilder.Entity<TenantWithGlobalIndex>(b =>
            {
                b.IsTenantData();
                b.HasIndex(x => x.Name).IsUnique();
            });
            // Entidade de tenant declarada depois do filtro do ModuleDbContext: classificada, mas sem o filtro.
            modelBuilder.Entity<TenantWithoutFilter>().IsTenantData();
            modelBuilder.Entity<ValidTenant>(b =>
            {
                b.IsTenantData();
                b.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
                b.HasQueryFilter(ModuleDbContext.TenantFilterName, x => x.TenantId == Guid.Empty);
            });
            modelBuilder.Entity<ValidGlobal>().IsGlobalData();
        }
    }

    private sealed class Unclassified { public Guid Id { get; set; } }
    private sealed class TenantWithoutInterface { public Guid Id { get; set; } }
    private sealed class TenantWithGlobalIndex : ITenantEntity { public Guid Id { get; set; } public Guid TenantId { get; set; } public string Name { get; set; } = ""; }
    private sealed class TenantWithoutFilter : ITenantEntity { public Guid Id { get; set; } public Guid TenantId { get; set; } }
    private sealed class ValidTenant : ITenantEntity { public Guid Id { get; set; } public Guid TenantId { get; set; } public string Name { get; set; } = ""; }
    private sealed class ValidGlobal { public Guid Id { get; set; } }
}
