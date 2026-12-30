using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Shared.Contracts.Audit;
using Shared.Contracts.Common;
using Shared.Data;
using Shared.Data.Interceptors;
using Shared.Data.Outbox;
using Shared.Data.Tenancy;
using Shared.Kernel.Entities;
using Shared.Kernel.Tenancy;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Auditoria de dado de tenant (ADR-016, item 8): no contexto que liga a auditoria, a entidade de
/// tenant gera o <see cref="EntityChanged"/> com o tenant dela, que leva o registro para a trilha de tenant; a entidade
/// global continua sem tenant no evento, mesmo gravada dentro de um tenant; e o contexto com a auditoria desligada não
/// gera nada. Um interceptor depois da auditoria para a gravação antes do banco, e o teste lê o que ficou na Outbox.
/// </summary>
public sealed class TenantAuditTests
{
    [Fact]
    public async Task Tenant_entity_in_an_audited_context_produces_the_event_with_its_tenant()
    {
        var tenant = Guid.CreateVersion7();
        await using var db = new TenantContextUnderTest(auditEnabled: true);
        db.Add(new TenantThing(tenant));

        var events = await SaveAndReadOutboxAsync(db, tenant);

        var changed = events.ShouldHaveSingleItem();
        changed.TenantId.ShouldBe(tenant);
        changed.EntityName.ShouldBe(nameof(TenantThing));
        changed.Operation.ShouldBe(AuditOperations.Insert);
    }

    [Fact]
    public async Task Global_entity_saved_inside_a_tenant_produces_the_event_without_tenant()
    {
        var tenant = Guid.CreateVersion7();
        await using var db = new TenantContextUnderTest(auditEnabled: true);
        db.Add(new GlobalThing());

        var events = await SaveAndReadOutboxAsync(db, tenant);

        events.ShouldHaveSingleItem().TenantId.ShouldBeNull();
    }

    [Fact]
    public async Task Context_with_audit_disabled_produces_no_event_for_tenant_data()
    {
        var tenant = Guid.CreateVersion7();
        await using var db = new TenantContextUnderTest(auditEnabled: false);
        db.Add(new TenantThing(tenant));

        (await SaveAndReadOutboxAsync(db, tenant)).ShouldBeEmpty();
    }

    private static async Task<List<EntityChanged>> SaveAndReadOutboxAsync(DbContext db, Guid tenant)
    {
        using (TenantContext.Use(tenant, TenantOrigin.System))
        {
            await Should.ThrowAsync<StopBeforeDatabase.Stopped>(() => db.SaveChangesAsync());
        }

        return db.ChangeTracker.Entries<OutboxMessage>()
            .Select(e => e.Entity)
            .Where(m => m.Type == "audit.entity-changed.v1")
            .Select(m => JsonSerializer.Deserialize<EntityChanged>(m.Payload, JsonSerializerOptions.Web)!)
            .ToList();
    }

    private sealed class TenantContextUnderTest(bool auditEnabled) : ModuleDbContext(
        new DbContextOptionsBuilder<TenantContextUnderTest>().UseNpgsql("Host=localhost;Database=model_only")
            .AddInterceptors(new AuditSaveChangesInterceptor(new NoUser(), new AuditActionScope(), TimeProvider.System), new StopBeforeDatabase())
            .Options)
    {
        public override string Schema => "tenant_audit";
        public override bool AuditChangesEnabled => auditEnabled;

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<TenantThing>(b =>
            {
                b.ToTable("TenantThings");
                b.IsTenantData();
            });
            modelBuilder.Entity<GlobalThing>(b =>
            {
                b.ToTable("GlobalThings");
                b.IsGlobalData();
            });
            base.OnModelCreating(modelBuilder);
        }
    }

    /// <summary>Roda depois da auditoria e para a gravação antes de abrir conexão: o teste não precisa de banco.</summary>
    private sealed class StopBeforeDatabase : SaveChangesInterceptor
    {
        public sealed class Stopped : Exception;

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData,
            InterceptionResult<int> result, CancellationToken cancellationToken = default) => throw new Stopped();
    }

    private sealed class TenantThing(Guid tenantId) : BaseEntity, ITenantEntity
    {
        public Guid TenantId { get; private set; } = tenantId;
    }

    private sealed class GlobalThing : BaseEntity;

    private sealed class NoUser : ICurrentUser
    {
        public Guid? Id => null;
        public string? Name => null;
        public string? Email => null;
        public bool EmailVerified => false;
        public bool IsAuthenticated => false;
        public IReadOnlyCollection<string> Roles => [];
        public bool HasRole(string role) => false;
    }
}
