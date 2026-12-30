using System.Net;
using Module.Email.Domain;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Email;

/// <summary>
/// Rota pública dos avisos de entrega (ADR-018): só aviso com
/// assinatura válida altera o registro, o mesmo aviso não muda nada de novo e o status nunca regride.
/// </summary>
[Collection(WebhookCollection.Name)]
public sealed class DeliveryEventsEndpointTests(WebhookApiFactory factory)
{
    [Fact]
    public async Task Valid_delivery_event_marks_the_delivery_as_delivered_with_the_event_time()
    {
        var (providerId, _) = await factory.AcceptedDeliveryAsync();
        var occurredAt = new DateTimeOffset(2026, 10, 14, 12, 0, 1, TimeSpan.Zero);

        var response = await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", providerId, occurredAt: occurredAt));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var delivery = await factory.DeliveryAsync(providerId);
        delivery.Status.ShouldBe(DeliveryStatus.Delivered);
        delivery.StatusAt.ShouldBe(occurredAt);
    }

    [Fact]
    public async Task Event_matches_the_delivery_by_message_id_when_the_provider_id_is_unknown()
    {
        var (providerId, messageId) = await factory.AcceptedDeliveryAsync();

        var response = await factory.PostEventAsync(WebhookApiFactory.Event("email.bounced", Guid.NewGuid().ToString("D"), messageId));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var delivery = await factory.DeliveryAsync(providerId);
        delivery.Status.ShouldBe(DeliveryStatus.Bounced);
        delivery.BounceType.ShouldBe("Permanent");
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("wrong")]
    [InlineData("stale")]
    public async Task Event_without_a_valid_signature_is_refused_and_changes_nothing(string problem)
    {
        var (providerId, _) = await factory.AcceptedDeliveryAsync();
        var eventId = "msg_" + Guid.NewGuid().ToString("N");
        var body = WebhookApiFactory.Event("email.delivered", providerId);
        var now = DateTimeOffset.UtcNow;

        var response = problem switch
        {
            "missing" => await factory.PostEventAsync(body, eventId, omitHeaders: true),
            "wrong" => await factory.PostEventAsync(body, eventId, signature: "v1," + Convert.ToBase64String(new byte[32])),
            _ => await factory.PostEventAsync(body, eventId, signedAt: now.AddMinutes(-10)),
        };

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await factory.DeliveryAsync(providerId)).Status.ShouldBe(DeliveryStatus.Accepted);
        (await factory.ProcessedEventsAsync(eventId)).ShouldBe(0);
    }

    [Fact]
    public async Task Body_above_the_limit_is_refused_before_the_signature()
    {
        var response = await factory.PostEventAsync(new string('x', 65 * 1024), omitHeaders: true);

        response.StatusCode.ShouldBe(HttpStatusCode.RequestEntityTooLarge);
    }

    [Fact]
    public async Task Signed_but_unreadable_event_is_a_bad_request()
    {
        var response = await factory.PostEventAsync("""{"data":{}}""");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Same_event_twice_is_confirmed_without_changing_the_record_again()
    {
        var (providerId, _) = await factory.AcceptedDeliveryAsync();
        var eventId = "msg_" + Guid.NewGuid().ToString("N");
        var first = new DateTimeOffset(2026, 10, 14, 12, 0, 0, TimeSpan.Zero);
        await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", providerId, occurredAt: first), eventId);

        var again = await factory.PostEventAsync(
            WebhookApiFactory.Event("email.complained", providerId, occurredAt: first.AddMinutes(5)), eventId);

        again.StatusCode.ShouldBe(HttpStatusCode.OK);
        var delivery = await factory.DeliveryAsync(providerId);
        delivery.Status.ShouldBe(DeliveryStatus.Delivered);
        delivery.StatusAt.ShouldBe(first);
        (await factory.ProcessedEventsAsync(eventId)).ShouldBe(1);
    }

    [Fact]
    public async Task Ignored_type_is_confirmed_and_changes_nothing()
    {
        var (providerId, _) = await factory.AcceptedDeliveryAsync();

        foreach (var type in new[] { "email.opened", "email.clicked", "email.failed", "email.delivery_delayed" })
            (await factory.PostEventAsync(WebhookApiFactory.Event(type, providerId))).StatusCode.ShouldBe(HttpStatusCode.OK);

        (await factory.DeliveryAsync(providerId)).Status.ShouldBe(DeliveryStatus.Accepted);
    }

    [Fact]
    public async Task Event_without_a_registered_delivery_is_confirmed()
    {
        var response = await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", Guid.NewGuid().ToString("D")));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Late_delivery_never_undoes_a_bounce_and_a_complaint_replaces_a_delivery()
    {
        var (bounced, _) = await factory.AcceptedDeliveryAsync();
        await factory.PostEventAsync(WebhookApiFactory.Event("email.bounced", bounced));
        await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", bounced));
        (await factory.DeliveryAsync(bounced)).Status.ShouldBe(DeliveryStatus.Bounced);

        var (complained, _) = await factory.AcceptedDeliveryAsync();
        await factory.PostEventAsync(WebhookApiFactory.Event("email.delivered", complained));
        await factory.PostEventAsync(WebhookApiFactory.Event("email.complained", complained));
        (await factory.DeliveryAsync(complained)).Status.ShouldBe(DeliveryStatus.Complained);
    }

    [Fact]
    public async Task Route_stays_out_of_the_openapi_document()
    {
        using var client = factory.CreateClient();
        using var document = System.Text.Json.JsonDocument.Parse(await client.GetStringAsync("/openapi/v1.json"));

        document.RootElement.GetProperty("paths").EnumerateObject().Select(path => path.Name)
            .ShouldNotContain(path => path.Contains("delivery-events", StringComparison.Ordinal));
    }
}

/// <summary>Com o recebimento desligado (padrão), a rota não existe.</summary>
[Collection(ApiCollection.Name)]
public sealed class DeliveryEventsDisabledTests(ApiFactory factory)
{
    [Fact]
    public async Task Disabled_webhook_has_no_route()
    {
        using var client = factory.CreateClient();

        var response = await client.PostAsync(WebhookApiFactory.Route, new StringContent("{}"));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}
