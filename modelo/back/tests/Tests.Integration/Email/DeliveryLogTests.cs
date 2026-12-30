using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Module.Email.Domain;
using Module.Email.Shared;
using Module.Identity.Shared;
using Shared.Messaging.Email;
using Shared.Messaging.Email.Templates;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Email;

/// <summary>
/// Registro de envios com PostgreSQL real (ADR-018): um registro por (categoria, chave), tentativas
/// e recusas contadas, nada pessoal guardado, confirmado fora da transação de quem pediu o envio e apagado pela retenção.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class DeliveryLogTests(ApiFactory factory)
{
    private const string Recipient = "ana.registro@example.test";
    private const string CompanyName = "Empresa Registro Confidencial";

    [Fact]
    public async Task Accepted_delivery_is_registered_with_the_server_identifier()
    {
        await using var smtp = FakeSmtpServer.Start();
        var key = NewKey();

        await Sender(smtp).SendAsync(Message(key), CancellationToken.None);

        var delivery = await DeliveryAsync(key);
        delivery.Status.ShouldBe(DeliveryStatus.Accepted);
        delivery.StatusRank.ShouldBe((short)1);
        delivery.Attempts.ShouldBe(1);
        delivery.FailedAttempts.ShouldBe(0);
        delivery.AcceptedAt.ShouldNotBeNull();
        delivery.StatusAt.ShouldBe(delivery.AcceptedAt.Value);
        delivery.MessageId.ShouldBe($"<{delivery.Id:D}@example.test>");
        Guid.TryParse(delivery.ProviderMessageId, out _).ShouldBeTrue();
        smtp.Messages.ShouldHaveSingleItem().ShouldContain("Message-Id: " + delivery.MessageId, Case.Insensitive);
    }

    [Fact]
    public async Task Refusal_then_acceptance_keeps_one_record_with_both_attempts()
    {
        await using var smtp = FakeSmtpServer.Start();
        smtp.RejectNext(1);
        var key = NewKey();

        await Should.ThrowAsync<EmailDeliveryException>(() => Sender(smtp).SendAsync(Message(key), CancellationToken.None));
        var refused = await DeliveryAsync(key);
        refused.Status.ShouldBe(DeliveryStatus.Pending);
        refused.FailedAttempts.ShouldBe(1);
        refused.LastFailureAt.ShouldNotBeNull();

        await Sender(smtp).SendAsync(Message(key), CancellationToken.None);

        var delivery = await DeliveryAsync(key);
        delivery.Id.ShouldBe(refused.Id);
        delivery.MessageId.ShouldBe(refused.MessageId);
        delivery.Attempts.ShouldBe(2);
        delivery.FailedAttempts.ShouldBe(1);
        delivery.Status.ShouldBe(DeliveryStatus.Accepted);
    }

    /// <summary>O handler roda na transação da Inbox: o rollback dele não pode apagar o registro de um e-mail que saiu.</summary>
    [Fact]
    public async Task Record_survives_the_rollback_of_the_caller_transaction()
    {
        await using var smtp = FakeSmtpServer.Start();
        var key = NewKey();

        await factory.WithServiceAsync(async sp =>
        {
            var db = sp.GetRequiredService<IdentityDbContext>();
            await using var transaction = await db.Database.BeginTransactionAsync();
            await Sender(smtp).SendAsync(Message(key), CancellationToken.None);
            await transaction.RollbackAsync();
            return 0;
        });

        (await DeliveryAsync(key)).Status.ShouldBe(DeliveryStatus.Accepted);
    }

    [Fact]
    public async Task Concurrent_attempts_for_the_same_delivery_keep_one_record()
    {
        var log = factory.Services.GetRequiredService<IEmailDeliveryLog>();
        var key = NewKey();

        var attempts = await Task.WhenAll(Enumerable.Range(0, 10)
            .Select(_ => Task.Run(() => log.BeginAsync("probe.invitation", key, "example.test", CancellationToken.None))));

        attempts.Select(a => a.DeliveryId).Distinct().ShouldHaveSingleItem();
        attempts.Select(a => a.MessageId).Distinct().ShouldHaveSingleItem();
        (await DeliveryAsync(key)).Attempts.ShouldBe(10);
    }

    [Fact]
    public async Task Late_acceptance_never_moves_a_greater_status_back()
    {
        var log = factory.Services.GetRequiredService<IEmailDeliveryLog>();
        var key = NewKey();
        var attempt = await log.BeginAsync("probe.invitation", key, "example.test", CancellationToken.None);
        await ExecuteAsync(db => db.Database.ExecuteSqlAsync(
            $"""UPDATE "Email"."Deliveries" SET "Status" = 'Delivered', "StatusRank" = 2 WHERE "Id" = {attempt.DeliveryId}"""));

        await log.AcceptedAsync(attempt.DeliveryId, "56761188-7520-42d8-8898-ff6fc54ce618", CancellationToken.None);

        var delivery = await DeliveryAsync(key);
        delivery.Status.ShouldBe(DeliveryStatus.Delivered);
        delivery.StatusRank.ShouldBe((short)2);
        delivery.ProviderMessageId.ShouldBe("56761188-7520-42d8-8898-ff6fc54ce618");
    }

    /// <summary>Nenhuma coluna do registro guarda endereço, assunto, corpo ou valor de variável.</summary>
    [Fact]
    public async Task Record_holds_no_personal_data()
    {
        await using var smtp = FakeSmtpServer.Start();
        var key = NewKey();

        await Sender(smtp).SendAsync(Message(key), CancellationToken.None);

        var row = string.Join("|", (await ExecuteAsync(db => db.Database.SqlQuery<string>(
            $"""SELECT CAST(d AS text) AS "Value" FROM "Email"."Deliveries" AS d WHERE "IdempotencyKey" = {key}""").ToListAsync())).ShouldHaveSingleItem());
        foreach (var forbidden in new[] { Recipient, "ana.registro", CompanyName, "Convite para acessar", "aceitar?company" })
            row.ShouldNotContain(forbidden);
        var audited = await ExecuteAsync(db => db.Database.SqlQuery<int>(
            $"""SELECT CAST(COUNT(*) AS int) AS "Value" FROM "Audit"."AuditRecords" WHERE "Module" = 'Email'""").SingleAsync());
        audited.ShouldBe(0);
    }

    [Fact]
    public async Task Retention_removes_records_older_than_the_configured_days_even_if_never_accepted()
    {
        var log = factory.Services.GetRequiredService<IEmailDeliveryLog>();
        var expired = NewKey();
        var pendingExpired = NewKey();
        var recent = NewKey();
        foreach (var key in new[] { expired, pendingExpired, recent })
            await log.BeginAsync("probe.invitation", key, "example.test", CancellationToken.None);
        var now = factory.Services.GetRequiredService<TimeProvider>().GetUtcNow();
        await SetStatusAtAsync(expired, now.AddDays(-91), "Accepted", 1);
        await SetStatusAtAsync(pendingExpired, now.AddDays(-91), "Pending", 0);
        await SetStatusAtAsync(recent, now.AddDays(-89), "Accepted", 1);

        await factory.Services.GetRequiredService<EmailRetentionService>().PruneAsync(CancellationToken.None);

        (await FindAsync(expired)).ShouldBeNull();
        (await FindAsync(pendingExpired)).ShouldBeNull();
        (await FindAsync(recent)).ShouldNotBeNull();
    }

    [Fact]
    public async Task Retention_also_removes_old_processed_event_ids()
    {
        var old = "msg_" + Guid.NewGuid().ToString("N");
        var recent = "msg_" + Guid.NewGuid().ToString("N");
        var now = factory.Services.GetRequiredService<TimeProvider>().GetUtcNow();
        var oldAt = now.AddDays(-91);
        var recentAt = now.AddDays(-1);
        await ExecuteAsync(db => db.Database.ExecuteSqlAsync(
            $"""INSERT INTO "Email"."ProcessedDeliveryEvents" ("Id", "ReceivedAt") VALUES ({old}, {oldAt}), ({recent}, {recentAt})"""));

        await factory.Services.GetRequiredService<EmailRetentionService>().PruneAsync(CancellationToken.None);

        (await ExecuteAsync(db => db.ProcessedDeliveryEvents.CountAsync(e => e.Id == old))).ShouldBe(0);
        (await ExecuteAsync(db => db.ProcessedDeliveryEvents.CountAsync(e => e.Id == recent))).ShouldBe(1);
    }

    private SmtpEmailSender Sender(FakeSmtpServer smtp) => new(
        Options.Create(new EmailOptions
        {
            From = "no-reply@example.test",
            Smtp = new EmailOptions.SmtpSettings { Host = "127.0.0.1", Port = smtp.Port, Security = EmailSecurity.None },
        }),
        factory.Services.GetRequiredService<EmailTemplateCatalog>(),
        factory.Services.GetRequiredService<IEmailDeliveryLog>());

    private static EmailMessage Message(string key) => new(Recipient, "probe.invitation", key, new Dictionary<string, string>
    {
        ["companyName"] = CompanyName,
        ["acceptUrl"] = "https://app.example.test/convites/aceitar?company=a&invitation=b",
        ["expiresAt"] = "20/10/2026 às 11:03",
    });

    private static string NewKey() => Guid.NewGuid().ToString("D");

    private async Task<Delivery> DeliveryAsync(string key) => (await FindAsync(key)).ShouldNotBeNull();

    private Task<Delivery?> FindAsync(string key) =>
        ExecuteAsync(db => db.Deliveries.AsNoTracking().SingleOrDefaultAsync(d => d.IdempotencyKey == key));

    private Task<int> SetStatusAtAsync(string key, DateTimeOffset at, string status, short rank) => ExecuteAsync(db => db.Database.ExecuteSqlAsync(
        $"""UPDATE "Email"."Deliveries" SET "StatusAt" = {at}, "Status" = {status}, "StatusRank" = {rank} WHERE "IdempotencyKey" = {key}"""));

    private Task<T> ExecuteAsync<T>(Func<EmailDbContext, Task<T>> action) =>
        factory.WithServiceAsync(sp => action(sp.GetRequiredService<EmailDbContext>()));
}
