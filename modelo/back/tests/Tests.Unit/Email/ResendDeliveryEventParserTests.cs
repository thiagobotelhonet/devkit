using System.Text;
using Module.Email.Domain;
using Module.Email.Webhooks;
using Shouldly;

namespace Tests.Unit.Email;

/// <summary>Leitura do aviso do Resend (ADR-018).</summary>
public sealed class ResendDeliveryEventParserTests
{
    [Theory]
    [InlineData("email.delivered", DeliveryStatus.Delivered)]
    [InlineData("email.bounced", DeliveryStatus.Bounced)]
    [InlineData("email.complained", DeliveryStatus.Complained)]
    public void Delivery_bounce_and_complaint_map_to_a_status(string type, DeliveryStatus status)
    {
        var parsed = Parse(Event(type));

        parsed.Status.ShouldBe(status);
        parsed.Type.ShouldBe(type);
        parsed.EmailId.ShouldBe("56761188-7520-42d8-8898-ff6fc54ce618");
        parsed.MessageId.ShouldBe("<0193f1a2-0000-7000-8000-000000000301@example.test>");
        parsed.OccurredAt.ShouldBe(new DateTimeOffset(2026, 10, 14, 12, 0, 1, TimeSpan.Zero));
    }

    [Theory]
    [InlineData("email.sent")]
    [InlineData("email.delivery_delayed")]
    [InlineData("email.failed")]
    [InlineData("email.opened")]
    [InlineData("email.clicked")]
    [InlineData("domain.updated")]
    public void Other_types_have_no_status(string type) =>
        Parse(Event(type)).Status.ShouldBeNull();

    [Fact]
    public void Bounce_type_is_kept_and_truncated()
    {
        Parse(Event("email.bounced", bounceType: "Permanent")).BounceType.ShouldBe("Permanent");
        Parse(Event("email.bounced", bounceType: new string('x', 40))).BounceType!.Length.ShouldBe(Delivery.BounceTypeMaxLength);
        Parse(Event("email.delivered", bounceType: "Permanent")).BounceType.ShouldBeNull();
    }

    [Theory]
    [InlineData("{")]
    [InlineData("[]")]
    [InlineData("""{"created_at":"2026-10-14T12:00:01Z"}""")]
    [InlineData("""{"type":"email.delivered"}""")]
    [InlineData("""{"type":1,"created_at":"2026-10-14T12:00:01Z"}""")]
    public void Unreadable_event_is_a_format_error_without_the_body(string json)
    {
        var error = Should.Throw<FormatException>(() => Parse(json));

        error.Message.ShouldNotContain("{");
    }

    [Fact]
    public void Personal_fields_never_reach_the_result()
    {
        var parsed = Parse(Event("email.delivered"));

        parsed.ToString().ShouldNotContain("ana@example.test");
        parsed.ToString().ShouldNotContain("Convite para");
    }

    [Theory]
    [InlineData("email.failed", "email.failed")]
    [InlineData("domain.updated", "other")]
    [InlineData(null, "other")]
    public void Metric_type_is_a_closed_set(string? type, string expected) =>
        ResendDeliveryEventParser.MetricType(type).ShouldBe(expected);

    private static DeliveryEvent Parse(string json) => ResendDeliveryEventParser.Parse(Encoding.UTF8.GetBytes(json));

    private static string Event(string type, string? bounceType = null) => $$"""
        {
          "type": "{{type}}",
          "created_at": "2026-10-14T12:00:01.000Z",
          "data": {
            "email_id": "56761188-7520-42d8-8898-ff6fc54ce618",
            "message_id": "<0193f1a2-0000-7000-8000-000000000301@example.test>",
            "from": "Devkit Produto <no-reply@example.test>",
            "to": ["ana@example.test"],
            "subject": "Convite para acessar Empresa",
            "tags": { "category": "x" }{{(bounceType is null ? "" : $$""", "bounce": { "type": "{{bounceType}}", "subType": "General" }""")}}
          }
        }
        """;
}
