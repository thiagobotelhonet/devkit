using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.TenancyProbe.Domain;
using Shared.Data;
using Shared.Data.Tenancy;

namespace Module.TenancyProbe.Shared.Configurations;

internal sealed class ProbeRecordConfiguration : IEntityTypeConfiguration<ProbeRecord>
{
    public void Configure(EntityTypeBuilder<ProbeRecord> builder)
    {
        builder.ConfigureBaseEntity("ProbeRecords");
        builder.IsTenantData();
        builder.Property(x => x.Name).HasMaxLength(ProbeRecord.NameMaxLength);
        builder.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
    }
}

internal sealed class ProbeRecordEchoConfiguration : IEntityTypeConfiguration<ProbeRecordEcho>
{
    public void Configure(EntityTypeBuilder<ProbeRecordEcho> builder)
    {
        builder.ConfigureBaseEntity("ProbeRecordEchoes");
        builder.IsTenantData();
    }
}
