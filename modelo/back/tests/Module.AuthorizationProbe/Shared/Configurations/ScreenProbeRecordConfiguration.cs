using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.AuthorizationProbe.Domain;
using Shared.Data;
using Shared.Data.Tenancy;

namespace Module.AuthorizationProbe.Shared.Configurations;

internal sealed class ScreenProbeRecordConfiguration : IEntityTypeConfiguration<ScreenProbeRecord>
{
    public void Configure(EntityTypeBuilder<ScreenProbeRecord> builder)
    {
        builder.ConfigureBaseEntity("ScreenProbeRecords");
        builder.IsTenantData();
        builder.Property(x => x.Name).HasMaxLength(ScreenProbeRecord.NameMaxLength);
        builder.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
    }
}
