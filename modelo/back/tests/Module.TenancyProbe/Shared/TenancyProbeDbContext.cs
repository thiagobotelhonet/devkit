using Microsoft.EntityFrameworkCore;
using Module.TenancyProbe.Domain;
using Shared.Data;
using Shared.Data.Migrations;

namespace Module.TenancyProbe.Shared;

/// <summary>
/// Contexto do módulo de teste. Auditoria desligada: o isolamento é o que se prova aqui; a trilha de tenant tem os
/// próprios testes.
/// </summary>
public sealed class TenancyProbeDbContext(DbContextOptions<TenancyProbeDbContext> options) : ModuleDbContext(options)
{
    public const string SchemaName = "TenancyProbe";
    public override string Schema => SchemaName;
    public override bool AuditChangesEnabled => false;

    public DbSet<ProbeRecord> Records => Set<ProbeRecord>();
    public DbSet<ProbeRecordEcho> Echoes => Set<ProbeRecordEcho>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(TenancyProbeDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }
}

public sealed class TenancyProbeDbContextFactory : DesignTimeDbContextFactoryBase<TenancyProbeDbContext>
{
    protected override string Schema => TenancyProbeDbContext.SchemaName;
    protected override TenancyProbeDbContext Create(DbContextOptions<TenancyProbeDbContext> options) => new(options);
}
