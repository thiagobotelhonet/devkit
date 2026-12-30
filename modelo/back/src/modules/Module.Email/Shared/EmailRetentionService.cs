using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Shared.Messaging.Email;

namespace Module.Email.Shared;

/// <summary>
/// Apaga os registros de envio cujo último status passou de <c>Email:RetentionDays</c>, e os avisos processados recebidos
/// antes desse prazo: na subida e depois de hora em hora, em lotes. Várias réplicas podem rodar ao mesmo tempo: o
/// <c>DELETE</c> é idempotente.
/// </summary>
internal sealed class EmailRetentionService(
    IServiceScopeFactory scopes, IOptions<EmailOptions> options, TimeProvider time, ILogger<EmailRetentionService> logger)
    : BackgroundService
{
    public const int BatchSize = 1000;
    private static readonly TimeSpan Interval = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await PruneAsync(stoppingToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogWarning("Retenção do registro de envios falhou ({ExceptionType}); tenta de novo na próxima hora.",
                    exception.GetType().Name);
            }
            try { await Task.Delay(Interval, time, stoppingToken); }
            catch (OperationCanceledException) { return; }
        }
    }

    /// <summary>Apaga tudo o que venceu, lote a lote; devolve quantos registros saíram.</summary>
    public async Task<int> PruneAsync(CancellationToken ct)
    {
        var cutoff = time.GetUtcNow().AddDays(-options.Value.RetentionDays);
        var total = 0;
        while (true)
        {
            await using var scope = scopes.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<EmailDbContext>();
            var deleted = await db.Database.ExecuteSqlAsync($"""
                -- Email.Deliveries.Prune
                DELETE FROM "Email"."Deliveries" WHERE "Id" IN (
                    SELECT "Id" FROM "Email"."Deliveries" WHERE "StatusAt" < {cutoff} LIMIT {BatchSize})
                """, ct);
            // Os avisos processados seguem o mesmo prazo: o fornecedor só repete um aviso por alguns dias.
            deleted += await db.Database.ExecuteSqlAsync($"""
                -- Email.ProcessedDeliveryEvents.Prune
                DELETE FROM "Email"."ProcessedDeliveryEvents" WHERE "Id" IN (
                    SELECT "Id" FROM "Email"."ProcessedDeliveryEvents" WHERE "ReceivedAt" < {cutoff} LIMIT {BatchSize})
                """, ct);
            total += deleted;
            if (deleted == 0) break;
        }
        if (total > 0) EmailModuleTelemetry.Pruned.Add(total);
        return total;
    }
}
