using Microsoft.EntityFrameworkCore;
using Shared.Data;
using Shared.Data.Migrations;

namespace Module.ModuleName.Shared;

/// <summary>
/// Contexto único do módulo ModuleName, no schema de mesmo nome (ARQ-29). Já traz as tabelas de mensageria do módulo
/// (Outbox, Inbox e recibos de comando). Cada entidade é mapeada em <c>Shared/Configurations/</c> e classificada com
/// <c>IsTenantData()</c> ou <c>IsGlobalData()</c> (DB-API-16, EXT-06); o <c>base.OnModelCreating</c> vem depois das
/// entidades, para o filtro de tenant e a exclusão lógica valerem nelas.
/// </summary>
public sealed class ModuleNameDbContext(DbContextOptions<ModuleNameDbContext> options) : ModuleDbContext(options)
{
    public const string SchemaName = "ModuleName";
    public override string Schema => SchemaName;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ModuleNameDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }
}

/// <summary>Usada só pelo <c>dotnet ef</c>, em tempo de design.</summary>
public sealed class ModuleNameDbContextFactory : DesignTimeDbContextFactoryBase<ModuleNameDbContext>
{
    protected override string Schema => ModuleNameDbContext.SchemaName;
    protected override ModuleNameDbContext Create(DbContextOptions<ModuleNameDbContext> options) => new(options);
}
