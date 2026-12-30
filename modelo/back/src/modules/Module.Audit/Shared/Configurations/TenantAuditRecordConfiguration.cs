using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.Audit.Domain;
using Shared.Data.Tenancy;

namespace Module.Audit.Shared.Configurations;

/// <summary>
/// Tabela <c>Audit.TenantAuditRecords</c>: as colunas de <c>AuditRecords</c> mais o tenant, dado de tenant com RLS pela
/// migração <c>AddTenantAuditRecords</c>. Append-only como a trilha da plataforma: o tipo é <c>IImmutableRecord</c>, e o
/// runtime recebe só <c>SELECT</c> e <c>INSERT</c>. É a exceção ao índice único com <c>TenantId</c> (ADR-016, item 6): a
/// trilha não tem chave natural, e a unicidade é a do Id do evento.
/// </summary>
internal sealed class TenantAuditRecordConfiguration : IEntityTypeConfiguration<TenantAuditRecord>
{
    public void Configure(EntityTypeBuilder<TenantAuditRecord> builder)
    {
        builder.IsTenantData();
        builder.ToTable("TenantAuditRecords");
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

        // A consulta de uma trilha por tenant: o tenant, o módulo e o período.
        builder.HasIndex(r => new { r.TenantId, r.Module, r.OccurredOn });
    }
}
