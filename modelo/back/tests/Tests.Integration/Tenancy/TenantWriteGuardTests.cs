using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.TenancyProbe.Domain;
using Module.TenancyProbe.Shared;
using Shared.Kernel.Tenancy;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Tenancy;

/// <summary>
/// Gravação de dado de tenant (ADR-016, item 1): o tenant vem só do contexto, nunca de quem grava, e não
/// muda depois de gravado. Gravar sem contexto é contrato violado.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TenantWriteGuardTests(ApiFactory factory)
{
    [Fact]
    public async Task Writing_tenant_data_without_tenant_context_throws_and_writes_nothing()
    {
        var name = "sem contexto " + Guid.NewGuid().ToString("N")[..8];

        await Should.ThrowAsync<InvalidOperationException>(() => factory.WithServiceAsync(async sp =>
        {
            var db = sp.GetRequiredService<TenancyProbeDbContext>();
            db.Records.Add(ProbeRecord.Create(name));
            await db.SaveChangesAsync();
            return true;
        }));

        (await CountAsync(name)).ShouldBe(0);
    }

    [Fact]
    public async Task Tenant_comes_from_the_context_and_never_changes()
    {
        var alpha = Guid.CreateVersion7();
        var name = "com contexto " + Guid.NewGuid().ToString("N")[..8];
        var id = await factory.WithServiceAsync(async sp =>
        {
            using var _ = TenantContext.Use(alpha, TenantOrigin.System);
            var db = sp.GetRequiredService<TenancyProbeDbContext>();
            var record = ProbeRecord.Create(name);
            db.Records.Add(record);
            await db.SaveChangesAsync();
            return record.Id;
        });

        await Should.ThrowAsync<InvalidOperationException>(() => factory.WithServiceAsync(async sp =>
        {
            using var _ = TenantContext.Use(alpha, TenantOrigin.System);
            var db = sp.GetRequiredService<TenancyProbeDbContext>();
            var record = await db.Records.SingleAsync(r => r.Id == id);
            db.Entry(record).Property(nameof(ProbeRecord.TenantId)).CurrentValue = Guid.CreateVersion7();
            await db.SaveChangesAsync();
            return true;
        }));

        var tenant = await factory.WithServiceAsync(sp => sp.GetRequiredService<TenancyProbeDbContext>().Records
            .IgnoreQueryFilters().Where(r => r.Id == id).Select(r => r.TenantId).SingleAsync());
        tenant.ShouldBe(alpha);
    }

    private Task<int> CountAsync(string name) => factory.WithServiceAsync(sp =>
        sp.GetRequiredService<TenancyProbeDbContext>().Records.IgnoreQueryFilters().CountAsync(r => r.Name == name));
}
