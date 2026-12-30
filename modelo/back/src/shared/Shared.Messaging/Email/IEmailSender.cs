using System.Text.RegularExpressions;

namespace Shared.Messaging.Email;

/// <summary>
/// Envio de e-mail do projeto, para qualquer módulo (ADR-018). É efeito externo: chame só de um handler de evento de
/// integração ou de rotina fora de comando, nunca de caso de uso, porque um comando pode ser reexecutado do zero
/// (ADR-003). A falha volta como exceção, e a Outbox tenta de novo.
/// </summary>
public interface IEmailSender
{
    /// <exception cref="ArgumentException">Mensagem fora do contrato de <see cref="EmailMessage"/>.</exception>
    /// <exception cref="EmailDeliveryException">O servidor não aceitou a mensagem; a mensagem da exceção não tem dados dela.</exception>
    Task SendAsync(EmailMessage message, CancellationToken ct);
}

/// <summary>
/// Um e-mail a enviar. Assunto, texto e HTML vêm do template da <see cref="Category"/> no ambiente (ADR-018).
/// <see cref="To"/> e os valores de <see cref="Variables"/> são dados pessoais: nunca vão para log, trace nem métrica.
/// </summary>
/// <param name="To">Endereço do destinatário.</param>
/// <param name="Category">
/// Categoria declarada com <c>AddEmailCategory</c>, no formato <c>modulo.assunto</c>, em minúsculas, dígitos, ponto e
/// hífen, até 64 caracteres. Escolhe o template e é a única informação da mensagem que vai para métrica e trace.
/// </param>
/// <param name="IdempotencyKey">
/// Identificador estável do envio, escolhido por quem chama (o identificador do registro que originou o e-mail), com até 256
/// caracteres. Vai no cabeçalho de idempotência do servidor, quando configurado, para que a repetição não gere outro e-mail,
/// e identifica o envio no módulo que o pediu.
/// </param>
/// <param name="Variables">
/// Valores das variáveis da categoria. Toda variável usada pelo template precisa de valor não vazio; variável a mais é
/// ignorada. No HTML, os valores são escapados: um valor digitado por usuário nunca vira marcação.
/// </param>
public sealed partial record EmailMessage(
    string To, string Category, string IdempotencyKey, IReadOnlyDictionary<string, string> Variables)
{
    public const int IdempotencyKeyMaxLength = 256;

    /// <exception cref="ArgumentException">Campo obrigatório vazio ou fora do formato; a mensagem cita o campo, nunca o valor.</exception>
    internal void EnsureValid()
    {
        if (string.IsNullOrWhiteSpace(To)) throw new ArgumentException("Destinatário do e-mail vazio.", nameof(To));
        if (string.IsNullOrWhiteSpace(IdempotencyKey) || IdempotencyKey.Length > IdempotencyKeyMaxLength)
            throw new ArgumentException($"Chave de idempotência vazia ou com mais de {IdempotencyKeyMaxLength} caracteres.", nameof(IdempotencyKey));
        if (!IsValidCategory(Category))
            throw new ArgumentException("Categoria do e-mail fora do formato: minúsculas, dígitos, ponto e hífen, até 64 caracteres.", nameof(Category));
        if (Variables is null) throw new ArgumentException("Variáveis do e-mail ausentes.", nameof(Variables));
    }

    internal static bool IsValidCategory(string? category) => category is not null && CategoryFormat().IsMatch(category);

    [GeneratedRegex("^[a-z0-9.-]{1,64}$")]
    private static partial Regex CategoryFormat();
}

/// <summary>O servidor de e-mail não aceitou a mensagem. A mensagem é fixa: sem destinatário, servidor nem resposta dele.</summary>
public sealed class EmailDeliveryException(string message) : Exception(message);
