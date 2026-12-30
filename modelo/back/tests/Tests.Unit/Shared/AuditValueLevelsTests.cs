using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using NSubstitute;
using Shared.Contracts.Audit;
using Shared.Contracts.Common;
using Shared.Data;
using Shared.Data.Interceptors;
using Shared.Data.Outbox;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Os quatro níveis do que a trilha guarda de uma propriedade (ADR-020): <c>Sensitive</c> nunca aparece,
/// <c>AuditValue</c> aparece inteira, <c>AuditMasked</c> aparece mascarada na gravação, e o padrão tem o conteúdo
/// destruído. E o opt-out por entidade, <c>ExcludeFromAudit</c>, que não gera registro nenhum.
/// </summary>
public sealed class AuditValueLevelsTests
{
    private const string Document = "11222333000181";

    [Fact]
    public void Each_level_reaches_the_trail_as_declared()
    {
        var change = AuditOf(db => db.Rows.Add(new LevelsRow
        {
            Id = Guid.CreateVersion7(), Plain = "texto livre", Released = "liberado", Masked = Document, Secret = "segredo",
            ReleasedAndSecret = "vence o sensível",
        })).ShouldHaveSingleItem();

        var values = JsonSerializer.Deserialize<Dictionary<string, string?>>(change.NewData!)!;
        values[nameof(LevelsRow.Plain)].ShouldBe(AuditValueMask.DestroyedContent);
        values[nameof(LevelsRow.Released)].ShouldBe("liberado");
        values[nameof(LevelsRow.Masked)].ShouldBe("********000181");
        values[nameof(LevelsRow.Secret)].ShouldBe(AuditValueMask.DestroyedContent);
        values[nameof(LevelsRow.ReleasedAndSecret)].ShouldBe(AuditValueMask.DestroyedContent);
    }

    /// <summary>O valor inteiro do campo mascarado não aparece em lugar nenhum do evento.</summary>
    [Fact]
    public void The_whole_masked_value_never_reaches_the_event()
    {
        var change = AuditOf(db => db.Rows.Add(new LevelsRow { Id = Guid.CreateVersion7(), Masked = Document }))
            .ShouldHaveSingleItem();

        change.NewData!.ShouldNotContain(Document);
    }

    [Fact]
    public void An_entity_excluded_from_audit_produces_no_record() =>
        AuditOf(db => db.Excluded.Add(new ExcludedRow { Id = Guid.CreateVersion7(), Label = "fora" })).ShouldBeEmpty();

    private static List<EntityChanged> AuditOf(Action<LevelsProbeContext> write)
    {
        var options = new DbContextOptionsBuilder<LevelsProbeContext>()
            .UseNpgsql("Host=unused;Database=unused;Username=unused;Password=unused").Options;
        using var db = new LevelsProbeContext(options);
        write(db);

        var interceptor = new AuditSaveChangesInterceptor(Substitute.For<ICurrentUser>(), new AuditActionScope(), TimeProvider.System);
        interceptor.SavingChanges(new DbContextEventData(null!, null!, db), default);

        return db.ChangeTracker.Entries<OutboxMessage>()
            .Where(entry => entry.Entity.Type == "audit.entity-changed.v1")
            .Select(entry => JsonSerializer.Deserialize<EntityChanged>(entry.Entity.Payload, JsonOptions)!)
            .ToList();
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private sealed class LevelsRow
    {
        public Guid Id { get; set; }
        public string? Plain { get; set; }
        public string? Released { get; set; }
        public string? Masked { get; set; }
        public string? Secret { get; set; }
        public string? ReleasedAndSecret { get; set; }
    }

    private sealed class ExcludedRow
    {
        public Guid Id { get; set; }
        public string Label { get; set; } = "";
    }

    private sealed class LevelsProbeContext(DbContextOptions<LevelsProbeContext> options) : ModuleDbContext(options)
    {
        public override string Schema => "AuditLevelsProbe";
        public DbSet<LevelsRow> Rows => Set<LevelsRow>();
        public DbSet<ExcludedRow> Excluded => Set<ExcludedRow>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            var row = modelBuilder.Entity<LevelsRow>();
            row.Property(x => x.Released).AuditValue();
            row.Property(x => x.Masked).AuditMasked(6);
            row.Property(x => x.Secret).Sensitive();
            row.Property(x => x.ReleasedAndSecret).AuditValue().Sensitive();
            modelBuilder.Entity<ExcludedRow>().ExcludeFromAudit();
            base.OnModelCreating(modelBuilder);
        }
    }
}
