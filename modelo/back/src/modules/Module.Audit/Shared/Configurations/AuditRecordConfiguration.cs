using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.Audit.Domain;
using Shared.Data.Tenancy;

namespace Module.Audit.Shared.Configurations;

internal sealed class AuditRecordConfiguration : IEntityTypeConfiguration<AuditRecord>
{
    public void Configure(EntityTypeBuilder<AuditRecord> builder)
    {
        // Trilha da plataforma: global e sem RLS. Alteração de dado de tenant vai para TenantAuditRecords (ADR-016, item 8).
        builder.IsGlobalData();
        builder.ToTable("AuditRecords");
        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).ValueGeneratedNever();
        builder.Property(r => r.Module).HasMaxLength(50).IsRequired();
        builder.Property(r => r.EntityName).HasMaxLength(100).IsRequired();
        builder.Property(r => r.EntityId).HasMaxLength(100).IsRequired();
        builder.Property(r => r.Operation).HasMaxLength(20).IsRequired();
        builder.Property(r => r.PreviousData).HasColumnType("jsonb");
        builder.Property(r => r.NewData).HasColumnType("jsonb");
        builder.Property(r => r.UserName).HasMaxLength(150);
        builder.Property(r => r.TraceId).HasMaxLength(64);
        builder.Property(r => r.ActionCode).HasMaxLength(100);
        // Sem limite de tamanho, contra a convenção de 200 caracteres de ModuleModelConventions: com a coluna curta, um
        // detalhe longo faria a gravação falhar no consumidor da Outbox, que repetiria a mensagem e pararia a trilha
        // (ADR-020). O PostgreSQL ignora tamanho em `text`; trocar o tipo aqui devolveria `varchar(200)` em silêncio.
        builder.Property(r => r.ActionDetail).HasColumnType("text");
        builder.HasIndex(r => new { r.Module, r.EntityName, r.EntityId });
        builder.HasIndex(r => r.OccurredOn);
        builder.HasIndex(r => r.UserId);

        // Índices dos filtros por ação e por recorte, não de invariante. O momento entra junto porque todo filtro é
        // combinado com o período e a ordenação padrão.
        builder.HasIndex(r => new { r.ActionCode, r.OccurredOn });
        builder.HasIndex(r => new { r.AffectedScopeId, r.OccurredOn });
    }
}
