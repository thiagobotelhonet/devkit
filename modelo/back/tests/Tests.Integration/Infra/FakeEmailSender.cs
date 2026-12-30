using System.Collections.Concurrent;
using Shared.Messaging.Email;

namespace Tests.Integration.Infra;

/// <summary>
/// Envio de e-mail no lugar do SMTP (ADR-018): guarda as mensagens aceitas e simula falha do servidor. A montagem e o envio
/// reais são cobertos pelos testes unitários do <c>SmtpEmailSender</c>.
/// </summary>
public sealed class FakeEmailSender : IEmailSender
{
    private int failures;

    public ConcurrentQueue<EmailMessage> Messages { get; } = new();

    /// <summary>Tentativas que chegaram ao envio, inclusive as que falharam: a mesma chave de idempotência em todas.</summary>
    public ConcurrentQueue<EmailMessage> Attempts { get; } = new();

    /// <summary>Quantas das próximas mensagens falham, como o servidor fora do ar.</summary>
    public void FailNext(int count = 1) => Interlocked.Exchange(ref failures, count);

    public void Reset()
    {
        Messages.Clear();
        Attempts.Clear();
        Interlocked.Exchange(ref failures, 0);
    }

    public Task SendAsync(EmailMessage message, CancellationToken ct)
    {
        Attempts.Enqueue(message);
        if (Interlocked.Decrement(ref failures) >= 0) throw new EmailDeliveryException("Falha simulada do servidor de e-mail.");
        Interlocked.Exchange(ref failures, 0);
        Messages.Enqueue(message);
        return Task.CompletedTask;
    }
}
