using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using MimeKit;

namespace Shared.Messaging.Email;

/// <summary>
/// Configuração <c>Email</c> do envio (ADR-018). O servidor é o mesmo do provedor de identidade em cada ambiente; o código
/// não cita fornecedor nem marca, e trocar de servidor é só configuração.
/// </summary>
public sealed class EmailOptions
{
    public const string Section = "Email";

    /// <summary>Endereço do remetente, num domínio que o servidor aceita.</summary>
    public string From { get; set; } = "";

    /// <summary>Nome exibido do remetente; opcional.</summary>
    public string FromName { get; set; } = "";

    /// <summary>
    /// Nome do cabeçalho de idempotência do servidor, quando ele tiver um, que recebe a
    /// <see cref="EmailMessage.IdempotencyKey"/>. Vazio, o cabeçalho não é enviado.
    /// </summary>
    public string IdempotencyKeyHeader { get; set; } = "";

    public SmtpSettings Smtp { get; set; } = new();

    public TemplateSettings Templates { get; set; } = new();

    /// <summary>
    /// Dias que o registro de um envio fica guardado depois do último status (ADR-018). Mínimo de 30, o mesmo piso
    /// da Inbox.
    /// </summary>
    public int RetentionDays { get; set; } = 90;

    public WebhookSettings Webhook { get; set; } = new();

    public sealed class TemplateSettings
    {
        /// <summary>
        /// Diretório com o layout e os templates de cada categoria (ADR-018). Caminho relativo
        /// parte da raiz de conteúdo do host. Os arquivos são lidos e validados uma vez, no startup.
        /// </summary>
        public string Path { get; set; } = "";
    }

    /// <summary>Recebimento dos avisos de entrega do fornecedor (ADR-018).</summary>
    public sealed class WebhookSettings
    {
        /// <summary>Desligado, a rota dos avisos não existe.</summary>
        public bool Enabled { get; set; }

        /// <summary>Segredo de assinatura (<c>whsec_</c> + base64); lido de <c>/run/secrets/Email__Webhook__SigningSecret</c>.</summary>
        public string SigningSecret { get; set; } = "";

        /// <summary>Diferença máxima, nos dois sentidos, entre o horário assinado do aviso e o relógio da API.</summary>
        public int ToleranceSeconds { get; set; } = 300;
    }

    public sealed class SmtpSettings
    {
        public string Host { get; set; } = "";
        public int Port { get; set; } = 587;
        public EmailSecurity Security { get; set; } = EmailSecurity.StartTls;

        /// <summary>Usuário do servidor; vazio, a conexão não autentica (servidor local de teste).</summary>
        public string UserName { get; set; } = "";

        /// <summary>Senha ou chave de API; lida de <c>/run/secrets/Email__Smtp__Password</c>.</summary>
        public string Password { get; set; } = "";
    }
}

/// <summary>Como a conexão com o servidor é protegida.</summary>
public enum EmailSecurity
{
    /// <summary>Sem TLS; só para servidor local de teste.</summary>
    None,

    /// <summary>Conexão aberta e promovida a TLS (porta 587).</summary>
    StartTls,

    /// <summary>TLS desde a conexão (porta 465).</summary>
    SslOnConnect,
}

/// <summary>Validação no startup; as mensagens citam a chave, nunca o valor.</summary>
public sealed partial class EmailOptionsValidation : IValidateOptions<EmailOptions>
{
    public ValidateOptionsResult Validate(string? name, EmailOptions options)
    {
        var failures = new List<string>();
        if (!IsPlainAddress(options.From, out _)) failures.Add("Configure Email:From só com o endereço; o nome vai em Email:FromName.");
        if (string.IsNullOrWhiteSpace(options.Smtp.Host)) failures.Add("Configure Email:Smtp:Host.");
        if (options.Smtp.Port is < 1 or > 65_535) failures.Add("Configure Email:Smtp:Port entre 1 e 65535.");
        if (!Enum.IsDefined(options.Smtp.Security)) failures.Add("Configure Email:Smtp:Security como None, StartTls ou SslOnConnect.");
        // A senha do servidor não trafega sem TLS; None só serve ao servidor local sem autenticação.
        if (options.Smtp.Security == EmailSecurity.None && (options.Smtp.UserName.Length > 0 || options.Smtp.Password.Length > 0))
            failures.Add("Configure Email:Smtp:Security como StartTls ou SslOnConnect quando houver usuário ou senha.");
        if (options.IdempotencyKeyHeader.Length > 0 && !HeaderName().IsMatch(options.IdempotencyKeyHeader))
            failures.Add("Configure Email:IdempotencyKeyHeader só com letras, dígitos e hífen, ou deixe vazio.");
        if (options.RetentionDays < MinimumRetentionDays)
            failures.Add($"Configure Email:RetentionDays com pelo menos {MinimumRetentionDays} dias.");
        if (options.Webhook.ToleranceSeconds is < 30 or > 600)
            failures.Add("Configure Email:Webhook:ToleranceSeconds entre 30 e 600.");
        if (options.Webhook.Enabled && !IsSigningSecret(options.Webhook.SigningSecret))
            failures.Add("Configure Email:Webhook:SigningSecret com o segredo whsec_ do fornecedor, ou desligue Email:Webhook:Enabled.");
        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }

    public const int MinimumRetentionDays = 30;

    /// <summary>Prefixo <c>whsec_</c> seguido de base64 não vazio.</summary>
    internal static bool IsSigningSecret(string value)
    {
        const string prefix = "whsec_";
        if (!value.StartsWith(prefix, StringComparison.Ordinal) || value.Length == prefix.Length) return false;
        var key = value[prefix.Length..];
        return Convert.TryFromBase64String(key, new byte[key.Length], out var written) && written > 0;
    }

    /// <summary>Endereço sem nome, lista nem forma sem domínio, como o envio usa remetente e destinatário.</summary>
    internal static bool IsPlainAddress(string value, [NotNullWhen(true)] out MailboxAddress? address) =>
        MailboxAddress.TryParse(value, out address) && string.IsNullOrEmpty(address.Name)
        && address.Address.Contains('@', StringComparison.Ordinal);

    [GeneratedRegex("^[A-Za-z0-9-]{1,64}$")]
    private static partial Regex HeaderName();
}
