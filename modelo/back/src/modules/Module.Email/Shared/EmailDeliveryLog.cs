using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Email.Domain;
using Shared.Messaging.Email;

namespace Module.Email.Shared;

/// <summary>
/// Registro de envios por SQL de infraestrutura (ADR-018). Cada chamada abre escopo e conexão próprios e
/// confirma sozinha, fora da transação do handler que pediu o envio. As atualizações são condicionais pela ordem do status,
/// então uma tentativa atrasada nunca desfaz um status maior gravado por um aviso do fornecedor.
/// </summary>
internal sealed class EmailDeliveryLog(IServiceScopeFactory scopes, TimeProvider time) : IEmailDeliveryLog
{
    private static readonly short AcceptedRank = DeliveryStatusOrder.Rank(DeliveryStatus.Accepted);

    public async Task<DeliveryAttempt> BeginAsync(string category, string idempotencyKey, string senderDomain, CancellationToken ct)
    {
        var now = time.GetUtcNow();
        var id = Guid.CreateVersion7(now);
        var messageId = $"<{id:D}@{senderDomain}>";
        var pending = nameof(DeliveryStatus.Pending);
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<EmailDbContext>();
        // O StatusAt nasce com a primeira tentativa: envio que nunca é aceito também expira pela retenção.
        var row = (await db.Database.SqlQuery<BeginRow>($"""
            -- Email.Deliveries.Begin
            INSERT INTO "Email"."Deliveries" ("Id", "Category", "IdempotencyKey", "MessageId", "Status", "StatusRank",
                "Attempts", "FailedAttempts", "FirstAttemptAt", "LastAttemptAt", "StatusAt")
            VALUES ({id}, {category}, {idempotencyKey}, {messageId}, {pending}, 0, 1, 0, {now}, {now}, {now})
            ON CONFLICT ("Category", "IdempotencyKey")
            DO UPDATE SET "Attempts" = "Deliveries"."Attempts" + 1, "LastAttemptAt" = EXCLUDED."LastAttemptAt"
            RETURNING "Id", "MessageId"
            """).ToListAsync(ct)).Single();
        return new DeliveryAttempt(row.Id, row.MessageId);
    }

    public async Task AcceptedAsync(Guid deliveryId, string? providerMessageId, CancellationToken ct)
    {
        var now = time.GetUtcNow();
        var accepted = nameof(DeliveryStatus.Accepted);
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<EmailDbContext>();
        // A trava da linha (FOR UPDATE) serializa com um aviso simultâneo; o rank anterior diz se o status mudou.
        var row = (await db.Database.SqlQuery<AcceptedRow>($"""
            -- Email.Deliveries.Accepted
            WITH previous AS (
                SELECT "Id", "StatusRank" FROM "Email"."Deliveries" WHERE "Id" = {deliveryId} FOR UPDATE
            )
            UPDATE "Email"."Deliveries" AS d SET
                "ProviderMessageId" = COALESCE(d."ProviderMessageId", CAST({providerMessageId} AS varchar(64))),
                "AcceptedAt" = COALESCE(d."AcceptedAt", {now}),
                "Status" = CASE WHEN previous."StatusRank" < {AcceptedRank} THEN {accepted} ELSE d."Status" END,
                "StatusAt" = CASE WHEN previous."StatusRank" < {AcceptedRank} THEN {now} ELSE d."StatusAt" END,
                "StatusRank" = GREATEST(previous."StatusRank", {AcceptedRank})
            FROM previous
            WHERE d."Id" = previous."Id"
            RETURNING d."Category" AS "Category", previous."StatusRank" AS "PreviousRank"
            """).ToListAsync(ct)).SingleOrDefault();
        if (row is not null && row.PreviousRank < AcceptedRank)
            EmailModuleTelemetry.StatusChanged.Add(1, new TagList { { "category", row.Category }, { "status", accepted } });
    }

    public async Task FailedAsync(Guid deliveryId, CancellationToken ct)
    {
        var now = time.GetUtcNow();
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<EmailDbContext>();
        await db.Database.ExecuteSqlAsync($"""
            -- Email.Deliveries.Failed
            UPDATE "Email"."Deliveries" SET "FailedAttempts" = "FailedAttempts" + 1, "LastFailureAt" = {now}
            WHERE "Id" = {deliveryId}
            """, ct);
    }

    private sealed record BeginRow(Guid Id, string MessageId);

    private sealed record AcceptedRow(string Category, short PreviousRank);
}
