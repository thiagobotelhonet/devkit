using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Net;
using Module.Email.Domain;
using Shared.Observability.Telemetry;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Email;

/// <summary>
/// Avisos simultâneos com PostgreSQL real (ADR-018) e privacidade do aviso: destinatário e
/// assunto do corpo nunca chegam a log, trace, métrica nem banco.
/// </summary>
[Collection(WebhookCollection.Name)]
public sealed class DeliveryEventsConcurrencyAndPrivacyTests(WebhookApiFactory factory)
{
    [Fact]
    public async Task Same_event_in_parallel_is_applied_once()
    {
        var (providerId, _) = await factory.AcceptedDeliveryAsync();
        var eventId = "msg_" + Guid.NewGuid().ToString("N");
        var body = WebhookApiFactory.Event("email.delivered", providerId);

        var responses = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => factory.PostEventAsync(body, eventId)));

        responses.ShouldAllBe(response => response.StatusCode == HttpStatusCode.OK);
        (await factory.ProcessedEventsAsync(eventId)).ShouldBe(1);
        (await factory.DeliveryAsync(providerId)).Status.ShouldBe(DeliveryStatus.Delivered);
    }

    [Fact]
    public async Task Delivery_and_complaint_in_parallel_always_end_as_complaint()
    {
        for (var round = 0; round < 20; round++)
        {
            var (providerId, _) = await factory.AcceptedDeliveryAsync();
            var delivered = WebhookApiFactory.Event("email.delivered", providerId);
            var complained = WebhookApiFactory.Event("email.complained", providerId);
            var posts = round % 2 == 0
                ? new[] { factory.PostEventAsync(delivered), factory.PostEventAsync(complained) }
                : new[] { factory.PostEventAsync(complained), factory.PostEventAsync(delivered) };

            await Task.WhenAll(posts);

            (await factory.DeliveryAsync(providerId)).Status.ShouldBe(DeliveryStatus.Complained);
        }
    }

    [Fact]
    public async Task Bounce_and_complaint_in_parallel_keep_one_of_them_and_never_go_back()
    {
        for (var round = 0; round < 10; round++)
        {
            var (providerId, _) = await factory.AcceptedDeliveryAsync();

            await Task.WhenAll(
                factory.PostEventAsync(WebhookApiFactory.Event("email.bounced", providerId)),
                factory.PostEventAsync(WebhookApiFactory.Event("email.complained", providerId)));
            await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", providerId));

            (await factory.DeliveryAsync(providerId)).Status.ShouldBeOneOf(DeliveryStatus.Bounced, DeliveryStatus.Complained);
        }
    }

    [Fact]
    public async Task Recipient_and_subject_of_the_event_never_reach_logs_traces_metrics_or_the_database()
    {
        const string to = "ana.privacidade.aviso@example.test";
        const string subject = "Assunto Confidencial do Aviso";
        var tags = new List<string>();
        using var activities = new ActivityListener
        {
            ShouldListenTo = source => source.Name == ModuleTelemetry.Prefix + ".Email",
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = activity => { lock (tags) tags.AddRange(activity.Tags.Select(t => $"{t.Key}={t.Value}")); },
        };
        ActivitySource.AddActivityListener(activities);
        using var meters = new MeterListener
        {
            InstrumentPublished = (instrument, listener) =>
            {
                if (instrument.Meter.Name == ModuleTelemetry.Prefix + ".Email") listener.EnableMeasurementEvents(instrument);
            },
        };
        meters.SetMeasurementEventCallback<long>((_, _, measured, _) =>
        {
            lock (tags) tags.AddRange(measured.ToArray().Select(t => $"{t.Key}={t.Value}"));
        });
        meters.Start();
        var (providerId, _) = await factory.AcceptedDeliveryAsync();

        await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", providerId, to: to, subject: subject));
        await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", providerId, to: to, subject: subject),
            signature: "v1,AAAA");

        var logs = string.Join("\n", factory.Logs.Select(log => log.RenderMessage() + string.Join(",", log.Properties.Select(p => p.Value.ToString()))));
        string recorded;
        lock (tags) recorded = string.Join("\n", tags);
        var stored = (await factory.DeliveryAsync(providerId)).ToString() ?? "";
        foreach (var forbidden in new[] { to, "ana.privacidade", subject })
        {
            logs.ShouldNotContain(forbidden);
            recorded.ShouldNotContain(forbidden);
            stored.ShouldNotContain(forbidden);
        }
        // O Serilog põe o valor entre aspas: "bad_signature".
        logs.ShouldContain("Aviso de entrega recusado");
        logs.ShouldContain("bad_signature");
        tags.Where(t => t.StartsWith("outcome=", StringComparison.Ordinal) || t.StartsWith("type=", StringComparison.Ordinal)
            || t.StartsWith("category=", StringComparison.Ordinal) || t.StartsWith("status=", StringComparison.Ordinal))
            .Count().ShouldBe(tags.Count);
    }
}
