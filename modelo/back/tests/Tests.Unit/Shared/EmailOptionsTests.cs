using Shared.Messaging.Email;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>Configuração <c>Email</c> validada no startup da API (ADR-018).</summary>
public sealed class EmailOptionsTests
{
    [Fact]
    public void Valid_options_have_no_failure() =>
        Failures(Valid()).ShouldBeEmpty();

    [Theory]
    [InlineData("from")]
    [InlineData("from-format")]
    [InlineData("from-with-name")]
    [InlineData("host")]
    [InlineData("port-low")]
    [InlineData("port-high")]
    [InlineData("security")]
    [InlineData("header")]
    public void Invalid_value_fails_and_the_message_names_the_key_without_the_value(string kind)
    {
        var options = Valid();
        options.Smtp.Password = "senha-secreta";
        switch (kind)
        {
            case "from": options.From = ""; break;
            case "from-format": options.From = "sem-arroba"; break;
            case "from-with-name": options.From = "Devkit Produto <no-reply@example.test>"; break;
            case "host": options.Smtp.Host = " "; break;
            case "port-low": options.Smtp.Port = 0; break;
            case "port-high": options.Smtp.Port = 65_536; break;
            case "security": options.Smtp.Security = (EmailSecurity)42; break;
            case "header": options.IdempotencyKeyHeader = "Resend Idempotency:Key"; break;
        }

        var failures = Failures(options);

        failures.ShouldNotBeEmpty();
        failures.ShouldAllBe(failure => failure.Contains("Email:") && !failure.Contains("senha-secreta"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("Resend-Idempotency-Key")]
    [InlineData("X-Idempotency-Key2")]
    public void Idempotency_header_is_optional_and_accepts_header_names(string header)
    {
        var options = Valid();
        options.IdempotencyKeyHeader = header;

        Failures(options).ShouldBeEmpty();
    }

    [Theory]
    [InlineData("resend", "")]
    [InlineData("", "chave")]
    public void Credential_without_tls_is_rejected(string userName, string password)
    {
        var options = Valid();
        options.Smtp.Security = EmailSecurity.None;
        options.Smtp.UserName = userName;
        options.Smtp.Password = password;

        Failures(options).ShouldContain(failure => failure.Contains("Email:Smtp:Security") && !failure.Contains("chave"));
    }

    [Fact]
    public void User_name_and_password_are_optional_for_a_local_server()
    {
        var options = Valid();
        options.Smtp.UserName = "";
        options.Smtp.Password = "";

        Failures(options).ShouldBeEmpty();
    }

    [Theory]
    [InlineData(29, false)]
    [InlineData(30, true)]
    [InlineData(90, true)]
    public void Retention_needs_at_least_30_days(int days, bool valid)
    {
        var options = Valid();
        options.RetentionDays = days;

        if (valid) Failures(options).ShouldBeEmpty();
        else Failures(options).ShouldBe(["Configure Email:RetentionDays com pelo menos 30 dias."]);
    }

    [Theory]
    [InlineData(29)]
    [InlineData(601)]
    public void Webhook_tolerance_stays_between_30_and_600_seconds(int seconds)
    {
        var options = Valid();
        options.Webhook.ToleranceSeconds = seconds;

        Failures(options).ShouldBe(["Configure Email:Webhook:ToleranceSeconds entre 30 e 600."]);
    }

    [Theory]
    [InlineData("")]
    [InlineData("whsec_")]
    [InlineData("whsec_não-é-base64")]
    [InlineData("c2VncmVkby1zZW0tcHJlZml4bw==")]
    public void Enabled_webhook_needs_a_whsec_secret_and_the_message_never_has_the_value(string secret)
    {
        var options = Valid();
        options.Webhook.Enabled = true;
        options.Webhook.SigningSecret = secret;

        var failure = Failures(options).ShouldHaveSingleItem();
        failure.ShouldContain("Email:Webhook:SigningSecret");
        if (secret.Length > 6) failure.ShouldNotContain(secret[6..]);
    }

    [Fact]
    public void Enabled_webhook_with_a_valid_secret_has_no_failure()
    {
        var options = Valid();
        options.Webhook.Enabled = true;
        options.Webhook.SigningSecret = "whsec_" + Convert.ToBase64String("segredo-de-teste-com-32-bytes!!!"u8.ToArray());

        Failures(options).ShouldBeEmpty();
    }

    [Fact]
    public void Disabled_webhook_needs_no_secret() =>
        Failures(Valid()).ShouldBeEmpty();

    private static EmailOptions Valid() => new()
    {
        From = "no-reply@example.test",
        FromName = "Devkit Produto de Teste",
        Smtp = new EmailOptions.SmtpSettings { Host = "smtp.example.test", Port = 587, Security = EmailSecurity.StartTls, UserName = "resend" },
    };

    private static List<string> Failures(EmailOptions options) =>
        new EmailOptionsValidation().Validate(null, options).Failures?.ToList() ?? [];
}
