using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.Email.Domain;
using Shared.Data.Tenancy;

namespace Module.Email.Shared.Configurations;

/// <summary>Tabela <c>Deliveries</c>. Os índices únicos protegem um registro por envio.</summary>
internal sealed class DeliveryConfiguration : IEntityTypeConfiguration<Delivery>
{
    public void Configure(EntityTypeBuilder<Delivery> builder)
    {
        builder.IsGlobalData();
        builder.ToTable("Deliveries", table => table.HasCheckConstraint("CK_Deliveries_StatusRank", "\"StatusRank\" BETWEEN 0 AND 3"));
        builder.HasKey(d => d.Id);
        builder.Property(d => d.Id).ValueGeneratedNever();
        builder.Property(d => d.Category).HasMaxLength(Delivery.CategoryMaxLength).IsRequired();
        builder.Property(d => d.IdempotencyKey).HasMaxLength(Delivery.IdempotencyKeyMaxLength).IsRequired();
        builder.Property(d => d.MessageId).HasMaxLength(Delivery.MessageIdMaxLength).IsRequired();
        builder.Property(d => d.ProviderMessageId).HasMaxLength(Delivery.ProviderMessageIdMaxLength);
        builder.Property(d => d.Status).HasConversion<string>().HasMaxLength(Delivery.StatusMaxLength).IsRequired();
        builder.Property(d => d.BounceType).HasMaxLength(Delivery.BounceTypeMaxLength);

        builder.HasIndex(d => new { d.Category, d.IdempotencyKey }).IsUnique().HasDatabaseName("IX_Deliveries_Category_IdempotencyKey");
        builder.HasIndex(d => d.MessageId).IsUnique().HasDatabaseName("IX_Deliveries_MessageId");
        builder.HasIndex(d => d.ProviderMessageId).IsUnique().HasFilter("\"ProviderMessageId\" IS NOT NULL")
            .HasDatabaseName("IX_Deliveries_ProviderMessageId");
        builder.HasIndex(d => d.StatusAt).HasDatabaseName("IX_Deliveries_StatusAt");
    }
}
