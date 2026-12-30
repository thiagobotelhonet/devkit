using Microsoft.EntityFrameworkCore;
using Module.AuthorizationProbe.Domain;
using Shared.Data;
using Shared.Data.Migrations;

namespace Module.AuthorizationProbe.Shared;

/// <summary>
/// Contexto do módulo de prova da autorização por tela. Auditoria desligada, como no TenancyProbe: o que se prova aqui
/// é a recusa, e a trilha de tenant tem os próprios testes.
/// </summary>
public sealed class AuthorizationProbeDbContext(DbContextOptions<AuthorizationProbeDbContext> options)
    : ModuleDbContext(options)
{
    public const string SchemaName = "AuthorizationProbe";
    public override string Schema => SchemaName;
    public override bool AuditChangesEnabled => false;

    public DbSet<ScreenProbeRecord> Records => Set<ScreenProbeRecord>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AuthorizationProbeDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }
}

public sealed class AuthorizationProbeDbContextFactory : DesignTimeDbContextFactoryBase<AuthorizationProbeDbContext>
{
    protected override string Schema => AuthorizationProbeDbContext.SchemaName;

    protected override AuthorizationProbeDbContext Create(DbContextOptions<AuthorizationProbeDbContext> options) =>
        new(options);
}
