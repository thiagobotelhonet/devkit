using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shared.Data;
using Shared.Data.Interceptors;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Security;

/// <summary>
/// <c>Sensitive()</c> vence <c>AuditValue()</c> na mesma propriedade, qualquer que seja a ordem das duas chamadas no
/// mapeamento: liberar o valor de um campo para a trilha não desfaz a marca de sensível. Nenhuma entidade de produção usa
/// as duas marcas, então a prova é feita com entidade de sonda num schema próprio, como a máscara por padrão do
/// <see cref="AuditPrivacyTests"/>.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class AuditSensitivePrecedenceTests(ApiFactory factory)
{
    [Fact]
    public async Task Sensitive_prevails_over_the_released_value_in_the_same_property()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var options = new DbContextOptionsBuilder<SensitivePrecedenceContext>().UseNpgsql(factory.ConnectionString)
            .AddInterceptors(scope.ServiceProvider.GetRequiredService<AuditSaveChangesInterceptor>()).Options;
        await using var db = new SensitivePrecedenceContext(options);
        await db.Database.ExecuteSqlRawAsync(db.Database.GenerateCreateScript());
        db.Rows.Add(new SensitiveRow
        {
            Id = Guid.CreateVersion7(),
            Released = "valor-liberado",
            Unmarked = "valor-sem-marca",
            ReleasedThenSensitive = "hash-de-senha",
            SensitiveThenReleased = "token-de-acesso",
        });

        await db.SaveChangesAsync();

        var payload = (await db.OutboxMessages.SingleAsync()).Payload;
        using var change = JsonDocument.Parse(payload);
        using var newData = JsonDocument.Parse(change.RootElement.GetProperty("newData").GetString()!);
        var after = newData.RootElement;
        after.GetProperty(nameof(SensitiveRow.Released)).GetString().ShouldBe("valor-liberado");
        // O que a trilha grava no lugar de um valor não liberado; a marca de sensível tem de chegar ao mesmo resultado.
        var hidden = after.GetProperty(nameof(SensitiveRow.Unmarked)).GetString();
        hidden.ShouldNotBe("valor-sem-marca");
        after.GetProperty(nameof(SensitiveRow.ReleasedThenSensitive)).GetString().ShouldBe(hidden);
        after.GetProperty(nameof(SensitiveRow.SensitiveThenReleased)).GetString().ShouldBe(hidden);
        payload.ShouldNotContain("hash-de-senha");
        payload.ShouldNotContain("token-de-acesso");
    }

    private sealed class SensitiveRow
    {
        public Guid Id { get; set; }
        public string Released { get; set; } = "";
        public string Unmarked { get; set; } = "";
        public string ReleasedThenSensitive { get; set; } = "";
        public string SensitiveThenReleased { get; set; } = "";
    }

    private sealed class SensitivePrecedenceContext(DbContextOptions<SensitivePrecedenceContext> options) : ModuleDbContext(options)
    {
        public override string Schema => "SensitivePrecedenceProbe";
        public DbSet<SensitiveRow> Rows => Set<SensitiveRow>();
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            var row = modelBuilder.Entity<SensitiveRow>();
            row.HasKey(r => r.Id);
            row.Property(r => r.Released).AuditValue();
            // As duas ordens de marcação, para que a precedência não dependa de qual chamada vem por último.
            row.Property(r => r.ReleasedThenSensitive).AuditValue().Sensitive();
            row.Property(r => r.SensitiveThenReleased).Sensitive().AuditValue();
            base.OnModelCreating(modelBuilder);
        }
    }
}
