using Microsoft.EntityFrameworkCore;
using Module.Email.Domain;
using Shared.Data;
using Shared.Data.Migrations;

namespace Module.Email.Shared;

/// <summary>
/// Contexto do módulo E-mail, schema <c>Email</c>: registro de envios (ADR-018). Dado global de
/// infraestrutura, sem <c>TenantId</c>. <see cref="AuditChangesEnabled"/> é falso: o registro não tem dado pessoal e é
/// escrito por SQL de infraestrutura; auditá-lo só duplicaria linhas.
/// </summary>
public sealed class EmailDbContext(DbContextOptions<EmailDbContext> options) : ModuleDbContext(options)
{
    public const string SchemaName = "Email";
    public override string Schema => SchemaName;
    public override bool AuditChangesEnabled => false;

    public DbSet<Delivery> Deliveries => Set<Delivery>();
    public DbSet<ProcessedDeliveryEvent> ProcessedDeliveryEvents => Set<ProcessedDeliveryEvent>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(EmailDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }
}

/// <summary>Usado apenas por <c>dotnet ef</c> em tempo de design.</summary>
public sealed class EmailDbContextFactory : DesignTimeDbContextFactoryBase<EmailDbContext>
{
    protected override string Schema => EmailDbContext.SchemaName;
    protected override EmailDbContext Create(DbContextOptions<EmailDbContext> options) => new(options);
}
