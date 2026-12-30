using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.Email.Domain;
using Shared.Data.Tenancy;

namespace Module.Email.Shared.Configurations;

/// <summary>Tabela <c>ProcessedDeliveryEvents</c>: a chave primária barra o mesmo aviso duas vezes.</summary>
internal sealed class ProcessedDeliveryEventConfiguration : IEntityTypeConfiguration<ProcessedDeliveryEvent>
{
    public void Configure(EntityTypeBuilder<ProcessedDeliveryEvent> builder)
    {
        builder.IsGlobalData();
        builder.ToTable("ProcessedDeliveryEvents");
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).HasMaxLength(ProcessedDeliveryEvent.IdMaxLength).ValueGeneratedNever();
        builder.HasIndex(e => e.ReceivedAt).HasDatabaseName("IX_ProcessedDeliveryEvents_ReceivedAt");
    }
}
