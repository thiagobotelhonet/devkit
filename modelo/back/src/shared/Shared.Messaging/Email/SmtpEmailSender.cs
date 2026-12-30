using System.Diagnostics;
using System.Diagnostics.Metrics;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;
using Shared.Messaging.Email.Templates;
using Shared.Observability.Telemetry;

namespace Shared.Messaging.Email;

/// <summary>
/// Envio por SMTP com MailKit (ADR-018). Uma conexão por mensagem: o volume é baixo, e não há conexão aberta para cair
/// entre envios. Não registra log nem usa o registro de protocolo do MailKit, que gravaria destinatário e corpo; a
/// telemetria leva só a categoria.
/// </summary>
internal sealed class SmtpEmailSender(IOptions<EmailOptions> options, EmailTemplateCatalog templates, IEmailDeliveryLog deliveries)
    : IEmailSender
{
    /// <summary>
    /// Espera máxima de cada operação com o servidor. Curta porque o envio roda dentro do limite do handler na Outbox
    /// (<c>Outbox:HandlerTimeoutSeconds</c>), junto com o que o handler fez antes.
    /// </summary>
    public static readonly TimeSpan OperationTimeout = TimeSpan.FromSeconds(10);

    public async Task SendAsync(EmailMessage message, CancellationToken ct)
    {
        var settings = options.Value;
        var mime = Compose(message, settings, templates);
        // Registro antes do servidor: sem ele, nenhum e-mail sai, e a Outbox tenta de novo. O
        // Message-ID vem do registro e é o mesmo em todas as tentativas, para o aviso do fornecedor achar o envio.
        var attempt = await deliveries.BeginAsync(message.Category, message.IdempotencyKey, SenderDomain(settings.From), ct);
        mime.MessageId = attempt.MessageId.Trim('<', '>');
        var tags = new TagList { { "category", message.Category } };
        using var activity = EmailTelemetry.Source.StartActivity("email.send", ActivityKind.Client);
        activity?.SetTag("category", message.Category);
        string response;
        try
        {
            using var client = new SmtpClient { Timeout = (int)OperationTimeout.TotalMilliseconds };
            await client.ConnectAsync(settings.Smtp.Host, settings.Smtp.Port, SocketOptions(settings.Smtp.Security), ct);
            if (!string.IsNullOrEmpty(settings.Smtp.UserName))
                await client.AuthenticateAsync(settings.Smtp.UserName, settings.Smtp.Password, ct);
            // A resposta final pode trazer o id do fornecedor; nunca vai para log nem trace. O SmtpSendRequest mantém a
            // recusa de destinatário como exceção, como no MailKit 4.
            var result = await client.SendAsync(new SmtpSendRequest(mime), ct);
            response = result.ResponseText;
            // Aceita pelo servidor, a mensagem já saiu: qualquer falha ou cancelamento no QUIT, de qualquer tipo, não pode virar
            // nova tentativa e segundo e-mail. Fica só o evento no span, para a falha recorrente aparecer na telemetria.
            try { await client.DisconnectAsync(quit: true, ct); }
            catch (Exception)
            {
                activity?.AddEvent(new ActivityEvent("email.quit_failed"));
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            EmailTelemetry.Failed.Add(1, tags);
            activity?.SetStatus(ActivityStatusCode.Error, "Canceled");
            throw;
        }
        // A mensagem do MailKit pode citar o destinatário recusado ou a resposta do servidor; só o tipo segue adiante.
        catch (Exception exception)
        {
            EmailTelemetry.Failed.Add(1, tags);
            activity?.SetStatus(ActivityStatusCode.Error, exception.GetType().Name);
            // A falha do envio é o que importa a quem chamou; não registrar a recusa só deixa a contagem menor.
            try { await deliveries.FailedAsync(attempt.DeliveryId, CancellationToken.None); }
            catch (Exception)
            {
                activity?.AddEvent(new ActivityEvent("email.delivery_log_failed"));
            }
            throw new EmailDeliveryException($"Falha no envio de e-mail: {exception.GetType().Name}.");
        }
        EmailTelemetry.Sent.Add(1, tags);
        // Falha aqui vira exceção e nova entrega pela Outbox: o servidor descarta a repetição pela chave de idempotência
        // dentro da janela dele, e o registro termina certo.
        await deliveries.AcceptedAsync(attempt.DeliveryId, ProviderMessageId(response), ct);
    }

    /// <summary>
    /// Monta a mensagem sem falar com o servidor: assunto, texto e HTML do template da categoria (<c>multipart/alternative</c>),
    /// com o cabeçalho de idempotência quando configurado.
    /// </summary>
    /// <exception cref="ArgumentException">Mensagem fora do contrato de <see cref="EmailMessage"/>.</exception>
    internal static MimeMessage Compose(EmailMessage message, EmailOptions settings, EmailTemplateCatalog templates)
    {
        message.EnsureValid();
        // Só endereço simples: nome, lista ou endereço sem domínio é contrato violado, não falha do servidor, e a exceção
        // do MimeKit citaria o valor.
        if (!EmailOptionsValidation.IsPlainAddress(message.To, out var to))
            throw new ArgumentException("Destinatário do e-mail fora do formato de endereço.", nameof(message));
        var rendered = templates.Render(message.Category, message.Variables);
        var mime = new MimeMessage();
        mime.From.Add(new MailboxAddress(settings.FromName, settings.From));
        mime.To.Add(to);
        mime.Subject = rendered.Subject;
        if (settings.IdempotencyKeyHeader.Length > 0) mime.Headers.Add(settings.IdempotencyKeyHeader, message.IdempotencyKey);
        mime.Body = new BodyBuilder { TextBody = rendered.Text, HtmlBody = rendered.Html }.ToMessageBody();
        return mime;
    }

    /// <summary>Domínio do remetente, para o <c>Message-ID</c> (validado no startup como endereço simples).</summary>
    internal static string SenderDomain(string from) => from[(from.LastIndexOf('@') + 1)..];

    /// <summary>Primeiro UUID na resposta final do servidor: o id do fornecedor, quando ele o devolve.</summary>
    internal static string? ProviderMessageId(string? response)
    {
        if (string.IsNullOrEmpty(response)) return null;
        foreach (var token in response.Split([' ', '<', '>', '[', ']', '(', ')', ',', ';', '='], StringSplitOptions.RemoveEmptyEntries))
            if (Guid.TryParseExact(token, "D", out var id)) return id.ToString("D");
        return null;
    }

    private static SecureSocketOptions SocketOptions(EmailSecurity security) => security switch
    {
        EmailSecurity.None => SecureSocketOptions.None,
        EmailSecurity.SslOnConnect => SecureSocketOptions.SslOnConnect,
        _ => SecureSocketOptions.StartTls,
    };
}

/// <summary>
/// Fonte e medidor do envio, com o prefixo da rota única de telemetria: o curinga <c>Modular.*</c> do OpenTelemetry
/// já os coleta (Shared.Observability). A única tag é a categoria do e-mail, de baixa cardinalidade e sem dado pessoal.
/// </summary>
internal static class EmailTelemetry
{
    public static readonly string Name = ModuleTelemetry.Prefix + ".Email";
    public static readonly ActivitySource Source = new(Name);
    public static readonly Meter Meter = new(Name);
    public static readonly Counter<long> Sent = Meter.CreateCounter<long>("email.sent", description: "E-mails aceitos pelo servidor");
    public static readonly Counter<long> Failed = Meter.CreateCounter<long>("email.failed", description: "E-mails não aceitos pelo servidor");
}
