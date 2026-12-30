using System.Security.Cryptography;
using System.Text;
using Shared.WebHost.Security;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>Assinatura dos avisos de entrega, formato Standard Webhooks (ADR-018).</summary>
public sealed class StandardWebhookSignatureTests
{
    private static readonly byte[] Key = "segredo-de-teste-com-32-bytes!!!"u8.ToArray();
    private static readonly byte[] OtherKey = "outro-segredo-de-teste-32-bytes!"u8.ToArray();
    private static readonly DateTimeOffset Now = new(2026, 10, 14, 12, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan Tolerance = TimeSpan.FromSeconds(300);
    private const string Id = "msg_2abc";
    private static readonly byte[] Body = """{"type":"email.delivered","data":{"to":["ana@example.test"]}}"""u8.ToArray();

    [Fact]
    public void Valid_signature_is_accepted() =>
        Check(Sign(Key, Now)).ShouldBe(SignatureCheck.Valid);

    /// <summary>
    /// Vetor fixo, com segredo, horário e assinatura conhecidos: uma assinatura feita por outra implementação do formato
    /// Standard Webhooks é aceita aqui, byte a byte.
    /// </summary>
    [Fact]
    public void Signature_of_a_known_vector_is_accepted()
    {
        var key = StandardWebhookSignature.Key("whsec_AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8="); // sem segredo: os bytes de 0 a 31
        var body = """{"userSubject":"u-1","resetUrl":"https://id.example.test/a?key=1","expiresAt":"2025-10-16T16:30:00Z"}"""u8;

        StandardWebhookSignature.Verify(key, "cb-1", "1760630400", "v1,s33oTPFH9VniS1oCIhh4jjes6Gti6WiRP2ZRk5sLTGo=", body,
            DateTimeOffset.FromUnixTimeSeconds(1760630400), Tolerance).ShouldBe(SignatureCheck.Valid);
    }

    [Fact]
    public void Secret_with_prefix_becomes_the_hmac_key() =>
        StandardWebhookSignature.Key("whsec_" + Convert.ToBase64String(Key)).ShouldBe(Key);

    [Fact]
    public void Body_changed_by_one_byte_is_rejected()
    {
        var changed = (byte[])Body.Clone();
        changed[^2] ^= 1;

        StandardWebhookSignature.Verify(Key, Id, Seconds(Now), Sign(Key, Now), changed, Now, Tolerance).ShouldBe(SignatureCheck.BadSignature);
    }

    [Fact]
    public void Other_secret_is_rejected() =>
        Check(Sign(OtherKey, Now)).ShouldBe(SignatureCheck.BadSignature);

    [Theory]
    [InlineData(-301)]
    [InlineData(301)]
    public void Timestamp_outside_the_tolerance_is_rejected_in_both_directions(int offsetSeconds)
    {
        var signedAt = Now.AddSeconds(offsetSeconds);

        StandardWebhookSignature.Verify(Key, Id, Seconds(signedAt), Sign(Key, signedAt), Body, Now, Tolerance)
            .ShouldBe(SignatureCheck.StaleTimestamp);
    }

    [Theory]
    [InlineData(-299)]
    [InlineData(299)]
    public void Timestamp_inside_the_tolerance_is_accepted(int offsetSeconds)
    {
        var signedAt = Now.AddSeconds(offsetSeconds);

        StandardWebhookSignature.Verify(Key, Id, Seconds(signedAt), Sign(Key, signedAt), Body, Now, Tolerance)
            .ShouldBe(SignatureCheck.Valid);
    }

    [Theory]
    [InlineData("id")]
    [InlineData("timestamp")]
    [InlineData("signature")]
    public void Missing_header_is_rejected(string missing)
    {
        var signature = Sign(Key, Now);

        StandardWebhookSignature.Verify(Key, missing == "id" ? null : Id, missing == "timestamp" ? "" : Seconds(Now),
            missing == "signature" ? " " : signature, Body, Now, Tolerance).ShouldBe(SignatureCheck.MissingHeader);
    }

    [Theory]
    [InlineData("agora")]
    [InlineData("-5")]
    [InlineData("99999999999999999999")]
    public void Timestamp_that_is_not_unix_seconds_is_rejected(string timestamp) =>
        StandardWebhookSignature.Verify(Key, Id, timestamp, Sign(Key, Now), Body, Now, Tolerance).ShouldBe(SignatureCheck.StaleTimestamp);

    /// <summary>Na troca de segredo o fornecedor envia mais de uma assinatura; basta uma bater.</summary>
    [Fact]
    public void Any_matching_signature_among_several_is_accepted() =>
        Check($"{Sign(OtherKey, Now)} {Sign(Key, Now)}").ShouldBe(SignatureCheck.Valid);

    [Fact]
    public void Signature_with_another_version_is_ignored() =>
        Check(Sign(Key, Now).Replace("v1,", "v2,", StringComparison.Ordinal)).ShouldBe(SignatureCheck.BadSignature);

    [Fact]
    public void Malformed_base64_is_rejected_without_exception() =>
        Check("v1,não-é-base64 v1,").ShouldBe(SignatureCheck.BadSignature);

    private static SignatureCheck Check(string signatures) =>
        StandardWebhookSignature.Verify(Key, Id, Seconds(Now), signatures, Body, Now, Tolerance);

    private static string Seconds(DateTimeOffset at) => at.ToUnixTimeSeconds().ToString(System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>Assina como o fornecedor: HMAC-SHA256 de "{id}.{timestamp}.{corpo}", em base64, com o prefixo da versão.</summary>
    private static string Sign(byte[] key, DateTimeOffset at) =>
        "v1," + Convert.ToBase64String(HMACSHA256.HashData(key, (byte[])[.. Encoding.UTF8.GetBytes($"{Id}.{Seconds(at)}."), .. Body]));
}
