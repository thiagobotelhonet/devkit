using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using MimeKit;
using Shared.Messaging.Email;
using Shared.Messaging.Email.Templates;
using Shared.Observability.Telemetry;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>Envio de e-mail do projeto (ADR-018).</summary>
public sealed class SmtpEmailSenderTests
{
    private const string Recipient = "ana.convidada@example.test";
    private const string FailureCategory = "tests.smtp-failure";

    [Fact]
    public void Message_has_sender_recipient_and_subject_and_bodies_from_the_category_template()
    {
        var mime = SmtpEmailSender.Compose(Message(), Options(), Templates);

        mime.From.Mailboxes.ShouldHaveSingleItem().Address.ShouldBe("no-reply@example.test");
        mime.From.Mailboxes.Single().Name.ShouldBe("Devkit Produto de Teste");
        mime.To.Mailboxes.ShouldHaveSingleItem().Address.ShouldBe(Recipient);
        mime.Subject.ShouldBe("Convite para Empresa Exemplo");
        mime.Body.ShouldBeOfType<MultipartAlternative>();
        // O MimeKit grava as quebras como CRLF, o fim de linha do protocolo.
        mime.TextBody!.ReplaceLineEndings("\n").ShouldBe(
            "Empresa Empresa Exemplo\nLink: https://app.example.test/aceitar?company=a&invitation=b\nVale até 20/10/2026 às 11:03\n--\nRodapé");
        mime.HtmlBody!.ShouldContain("<a href=\"https://app.example.test/aceitar?company=a&amp;invitation=b\">Aceitar convite</a>");
        mime.HtmlBody!.ShouldContain("<title>Convite para Empresa Exemplo</title>");
    }

    [Fact]
    public void Value_with_markup_reaches_the_html_as_text()
    {
        var variables = EmailTemplateFixture.Variables();
        variables["companyName"] = "Empresa <a href=\"https://falso.example\">clique</a>";

        var html = SmtpEmailSender.Compose(Message() with { Variables = variables }, Options(), Templates).HtmlBody!;

        html.ShouldNotContain("<a href=\"https://falso.example\">");
        html.Split("<a ").Length.ShouldBe(2);
    }

    [Fact]
    public void Idempotency_header_carries_the_key_only_when_configured()
    {
        var options = Options();
        options.IdempotencyKeyHeader = "Resend-Idempotency-Key";

        SmtpEmailSender.Compose(Message(), options, Templates).Headers["Resend-Idempotency-Key"].ShouldBe("chave-0001");
        SmtpEmailSender.Compose(Message(), Options(), Templates).Headers.ShouldNotContain(header => header.Field.Contains("Idempotency", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Sends_through_the_server_with_the_idempotency_header()
    {
        await using var server = await FakeSmtpServer.StartAsync();
        var options = Options(server.Port);
        options.IdempotencyKeyHeader = "Resend-Idempotency-Key";

        await Sender(options).SendAsync(Message(), CancellationToken.None);

        var data = server.Messages.ShouldHaveSingleItem();
        data.ShouldContain("Resend-Idempotency-Key: chave-0001");
        server.Recipients.ShouldBe([Recipient]);
    }

    /// <summary>Aceita a mensagem, a queda no QUIT não pode virar nova tentativa e segundo e-mail.</summary>
    [Fact]
    public async Task Connection_lost_after_the_message_is_accepted_counts_as_sent()
    {
        await using var server = await FakeSmtpServer.StartAsync(dropOnQuit: true);

        await Sender(Options(server.Port)).SendAsync(Message(), CancellationToken.None);

        server.Messages.ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Failure_is_an_exception_without_recipient_or_server_and_is_measured_by_category()
    {
        var port = FreePort();
        var spans = new List<Activity>();
        using var listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name == ModuleTelemetry.Prefix + ".Email",
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = span => { if ((string?)span.GetTagItem("category") == FailureCategory) spans.Add(span); },
        };
        ActivitySource.AddActivityListener(listener);
        var failures = new List<(long Value, string? Category)>();
        using var meters = new MeterListener
        {
            InstrumentPublished = (instrument, l) => { if (instrument.Meter.Name == ModuleTelemetry.Prefix + ".Email") l.EnableMeasurementEvents(instrument); },
        };
        meters.SetMeasurementEventCallback<long>((instrument, value, tags, _) =>
        {
            // O contador é global e outros testes rodam em paralelo: só a categoria deste teste conta.
            var category = tags.ToArray().Single(tag => tag.Key == "category").Value as string;
            if (instrument.Name == "email.failed" && category == FailureCategory) failures.Add((value, category));
        });
        meters.Start();

        var error = await Should.ThrowAsync<EmailDeliveryException>(() =>
            Sender(Options(port)).SendAsync(Message() with { Category = FailureCategory }, CancellationToken.None));

        error.Message.ShouldNotContain(Recipient);
        error.Message.ShouldNotContain("127.0.0.1");
        error.InnerException.ShouldBeNull();
        failures.ShouldBe([(1L, FailureCategory)]);
        var span = spans.ShouldHaveSingleItem();
        span.DisplayName.ShouldBe("email.send");
        span.Status.ShouldBe(ActivityStatusCode.Error);
        span.Tags.ShouldAllBe(tag => tag.Key == "category");
    }

    /// <summary>Registro antes do servidor e Message-ID estável vindo dele.</summary>
    [Fact]
    public async Task Delivery_is_registered_before_the_server_and_the_message_id_comes_from_the_registry()
    {
        await using var server = await FakeSmtpServer.StartAsync(dataResponse: "250 OK 56761188-7520-42d8-8898-ff6fc54ce618");
        var deliveries = new RecordingDeliveryLog();

        await Sender(Options(server.Port), deliveries).SendAsync(Message(), CancellationToken.None);

        deliveries.Calls.ShouldBe(["Begin:probe.invitation:chave-0001:example.test", "Accepted"]);
        deliveries.ProviderIds.ShouldBe(["56761188-7520-42d8-8898-ff6fc54ce618"]);
        server.Messages.ShouldHaveSingleItem().ShouldContain("Message-Id: " + deliveries.MessageId, Case.Insensitive);
    }

    [Fact]
    public async Task Response_without_an_identifier_registers_the_acceptance_without_one()
    {
        await using var server = await FakeSmtpServer.StartAsync();
        var deliveries = new RecordingDeliveryLog();

        await Sender(Options(server.Port), deliveries).SendAsync(Message(), CancellationToken.None);

        deliveries.ProviderIds.ShouldBe([null]);
    }

    [Fact]
    public async Task Server_failure_is_registered_as_a_failed_attempt_and_rethrown()
    {
        var deliveries = new RecordingDeliveryLog();

        await Should.ThrowAsync<EmailDeliveryException>(() => Sender(Options(FreePort()), deliveries).SendAsync(Message(), CancellationToken.None));

        deliveries.Calls.ShouldBe(["Begin:probe.invitation:chave-0001:example.test", "Failed"]);
    }

    [Fact]
    public async Task Registry_failure_sends_nothing()
    {
        await using var server = await FakeSmtpServer.StartAsync();

        await Should.ThrowAsync<InvalidOperationException>(() =>
            Sender(Options(server.Port), new RecordingDeliveryLog { FailOnBegin = true }).SendAsync(Message(), CancellationToken.None));

        server.Messages.ShouldBeEmpty();
    }

    [Theory]
    [InlineData("250 OK", null)]
    [InlineData("250 2.0.0 OK 56761188-7520-42D8-8898-FF6FC54CE618", "56761188-7520-42d8-8898-ff6fc54ce618")]
    [InlineData("250 OK <0193f1a2-0000-7000-8000-000000000301>", "0193f1a2-0000-7000-8000-000000000301")]
    [InlineData("250 queued as ABC123", null)]
    [InlineData("", null)]
    public void Provider_identifier_is_the_first_uuid_in_the_response(string response, string? expected) =>
        SmtpEmailSender.ProviderMessageId(response).ShouldBe(expected);

    public static TheoryData<string, string> InvalidMessages => new()
    {
        { "to", "" },
        { "key", "" },
        { "key", new string('k', 257) },
        { "category", "" },
        { "category", "Identity.Invitation" },
        { "category", "identity invitation" },
        { "category", new string('c', 65) },
        { "category", "tests.sem-template" },
        { "to", "ana,bruno@example.test" },
        { "to", "Ana <ana@example.test>" },
        { "to", "ana" },
        { "variables", "" },
    };

    [Theory]
    [MemberData(nameof(InvalidMessages))]
    public void Invalid_message_is_a_violated_contract(string field, string value)
    {
        var message = field switch
        {
            "to" => Message() with { To = value },
            "key" => Message() with { IdempotencyKey = value },
            "variables" => Message() with { Variables = new Dictionary<string, string>() },
            _ => Message() with { Category = value },
        };

        Should.Throw<ArgumentException>(() => SmtpEmailSender.Compose(message, Options(), Templates));
    }

    private static readonly EmailTemplateCatalog Templates = EmailTemplateFixture.CatalogWith(FailureCategory);

    private static SmtpEmailSender Sender(EmailOptions options, IEmailDeliveryLog? deliveries = null) =>
        new(Microsoft.Extensions.Options.Options.Create(options), Templates, deliveries ?? new RecordingDeliveryLog());

    private static EmailMessage Message() => new(
        To: Recipient,
        Category: EmailTemplateFixture.Category,
        IdempotencyKey: "chave-0001",
        Variables: EmailTemplateFixture.Variables());

    private static EmailOptions Options(int port = 2525) => new()
    {
        From = "no-reply@example.test",
        FromName = "Devkit Produto de Teste",
        Smtp = new EmailOptions.SmtpSettings { Host = "127.0.0.1", Port = port, Security = EmailSecurity.None },
    };

    private static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    /// <summary>Servidor SMTP mínimo, sem TLS nem autenticação, que guarda os destinatários e o conteúdo de cada mensagem.</summary>
    private sealed class FakeSmtpServer : IAsyncDisposable
    {
        private readonly TcpListener listener = new(IPAddress.Loopback, 0);
        private readonly CancellationTokenSource stop = new();
        private Task? loop;

        public int Port => ((IPEndPoint)listener.LocalEndpoint).Port;
        public List<string> Messages { get; } = [];
        public List<string> Recipients { get; } = [];

        private bool dropOnQuit;

        private string dataResponse = "250 OK";

        public static Task<FakeSmtpServer> StartAsync(bool dropOnQuit = false, string dataResponse = "250 OK")
        {
            var server = new FakeSmtpServer { dropOnQuit = dropOnQuit, dataResponse = dataResponse };
            server.listener.Start();
            server.loop = server.AcceptAsync();
            return Task.FromResult(server);
        }

        private async Task AcceptAsync()
        {
            while (!stop.IsCancellationRequested)
            {
                using var client = await listener.AcceptTcpClientAsync(stop.Token);
                await using var stream = client.GetStream();
                using var reader = new StreamReader(stream, Encoding.ASCII);
                await using var writer = new StreamWriter(stream, Encoding.ASCII) { NewLine = "\r\n", AutoFlush = true };
                await writer.WriteLineAsync("220 localhost ESMTP");
                while (await reader.ReadLineAsync(stop.Token) is { } line)
                {
                    var command = line.ToUpperInvariant();
                    if (command.StartsWith("EHLO", StringComparison.Ordinal) || command.StartsWith("HELO", StringComparison.Ordinal))
                        await writer.WriteLineAsync("250 localhost");
                    else if (command.StartsWith("RCPT TO:", StringComparison.Ordinal))
                    {
                        Recipients.Add(line[8..].Trim().Trim('<', '>'));
                        await writer.WriteLineAsync("250 OK");
                    }
                    else if (command == "DATA")
                    {
                        await writer.WriteLineAsync("354 End data with <CR><LF>.<CR><LF>");
                        var data = new StringBuilder();
                        while (await reader.ReadLineAsync(stop.Token) is { } dataLine && dataLine != ".") data.AppendLine(dataLine);
                        Messages.Add(data.ToString());
                        await writer.WriteLineAsync(dataResponse);
                    }
                    else if (command == "QUIT" && dropOnQuit) break;
                    else if (command == "QUIT")
                    {
                        await writer.WriteLineAsync("221 Bye");
                        break;
                    }
                    else await writer.WriteLineAsync("250 OK");
                }
            }
        }

        public async ValueTask DisposeAsync()
        {
            await stop.CancelAsync();
            listener.Stop();
            try { if (loop is not null) await loop; } catch (OperationCanceledException) { } catch (SocketException) { } catch (ObjectDisposedException) { }
            stop.Dispose();
        }
    }
}
