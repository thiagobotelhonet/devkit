using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Module.Email.Domain;
using Module.Email.Shared;

namespace Module.Email.Webhooks;

/// <summary>Desfecho do aviso, de uma lista fechada; vira rótulo de métrica.</summary>
internal enum DeliveryEventOutcome
{
    Applied,
    Duplicate,
    Ignored,
    Unmatched,
    Stale,
}

/// <summary>
/// Aplica um aviso de entrega já verificado, numa transação: grava o identificador do aviso (a
/// chave primária barra a repetição), e só então atualiza o status por <c>UPDATE</c> condicional pela ordem. Dois avisos do
/// mesmo envio ao mesmo tempo disputam a linha; o segundo reavalia a condição depois do primeiro, e o resultado final é o de
/// maior ordem, em qualquer ordem de chegada.
/// </summary>
internal sealed class DeliveryEventProcessor(EmailDbContext db, TimeProvider time)
{
    public async Task<DeliveryEventOutcome> ProcessAsync(string eventId, DeliveryEvent delivery, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var now = time.GetUtcNow();
        var recorded = await db.Database.ExecuteSqlAsync($"""
            -- Email.ProcessedDeliveryEvents.Record
            INSERT INTO "Email"."ProcessedDeliveryEvents" ("Id", "ReceivedAt") VALUES ({eventId}, {now}) ON CONFLICT DO NOTHING
            """, ct);
        var outcome = recorded == 0 ? DeliveryEventOutcome.Duplicate
            : delivery.Status is not { } status ? DeliveryEventOutcome.Ignored
            : await ApplyAsync(delivery, status, ct);
        await transaction.CommitAsync(ct);
        return outcome;
    }

    private async Task<DeliveryEventOutcome> ApplyAsync(DeliveryEvent delivery, DeliveryStatus status, CancellationToken ct)
    {
        if (delivery.EmailId is null && delivery.MessageId is null) return DeliveryEventOutcome.Unmatched;
        var rank = DeliveryStatusOrder.Rank(status);
        var name = status.ToString();
        var categories = await db.Database.SqlQuery<string>($"""
            -- Email.Deliveries.ApplyEvent
            UPDATE "Email"."Deliveries" SET "Status" = {name}, "StatusRank" = {rank}, "StatusAt" = {delivery.OccurredAt},
                "BounceType" = CAST({delivery.BounceType} AS varchar(16))
            WHERE ("ProviderMessageId" = CAST({delivery.EmailId} AS varchar(64)) OR "MessageId" = CAST({delivery.MessageId} AS varchar(320)))
                AND "StatusRank" < {rank}
            RETURNING "Category" AS "Value"
            """).ToListAsync(ct);
        if (categories.Count > 0)
        {
            foreach (var category in categories)
                EmailModuleTelemetry.StatusChanged.Add(1, new TagList { { "category", category }, { "status", name } });
            return DeliveryEventOutcome.Applied;
        }
        var exists = await db.Database.SqlQuery<bool>($"""
            -- Email.Deliveries.EventTarget
            SELECT EXISTS (SELECT 1 FROM "Email"."Deliveries"
                WHERE "ProviderMessageId" = CAST({delivery.EmailId} AS varchar(64)) OR "MessageId" = CAST({delivery.MessageId} AS varchar(320))) AS "Value"
            """).SingleAsync(ct);
        return exists ? DeliveryEventOutcome.Stale : DeliveryEventOutcome.Unmatched;
    }
}
