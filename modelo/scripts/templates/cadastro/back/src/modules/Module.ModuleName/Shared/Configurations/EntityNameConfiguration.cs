using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Module.ModuleName.Domain;
using Shared.Data;
using Shared.Data.Tenancy;
using Shared.Kernel.Text;

namespace Module.ModuleName.Shared.Configurations;

/// <summary>
/// Tabela de {{plural}}. O nome não vai para a trilha, que só diz que ele mudou: libere com <c>AuditValue()</c> o campo que
/// não é dado de pessoa.
/// </summary>
internal sealed class EntityNameConfiguration : IEntityTypeConfiguration<EntityName>
{
    public void Configure(EntityTypeBuilder<EntityName> builder)
    {
        builder.ConfigureBaseEntity("EntityPlural");
        builder.IsGlobalData();
        builder.Property(x => x.Name).HasMaxLength(EntityName.NameMaxLength);
        builder.Property(x => x.SearchName).HasMaxLength(EntityName.NameMaxLength * TextCleaning.MaxNormalizedGrowth);
        builder.Property(x => x.Version).IsRowVersion();
        // Só entre os que não foram excluídos: o nome de um excluído pode voltar.
        builder.HasIndex(x => x.SearchName).IsUnique().HasDatabaseName("UX_EntityPlural_SearchName").HasFilter("\"DeletedAt\" IS NULL");
    }
}
