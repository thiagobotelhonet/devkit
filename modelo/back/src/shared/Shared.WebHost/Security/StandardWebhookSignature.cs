using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;

namespace Shared.WebHost.Security;

/// <summary>Resultado da verificação; o motivo da recusa é de uma lista fechada, sem dado do aviso.</summary>
public enum SignatureCheck
{
    Valid,
    MissingHeader,
    StaleTimestamp,
    BadSignature,
}

/// <summary>
/// Assinatura de webhook no formato Standard Webhooks, sem SDK (ADR-018). Genérica: não depende do formato do corpo, do
/// fornecedor nem do nome dos cabeçalhos, que cada chamador lê (<c>svix-*</c> no Resend; <c>webhook-*</c> no formato
/// padrão).
/// </summary>
public static class StandardWebhookSignature
{
    private const string SecretPrefix = "whsec_";
    private const string VersionPrefix = "v1,";

    /// <summary>Chave HMAC do segredo <c>whsec_…</c> (validado no startup).</summary>
    public static byte[] Key(string secret) => Convert.FromBase64String(secret[SecretPrefix.Length..]);

    /// <summary>
    /// Confere o horário (até <paramref name="tolerance"/> nos dois sentidos) e a assinatura
    /// <c>Base64(HMACSHA256(chave, "{id}.{timestamp}.{corpo}"))</c>. Aceita se qualquer assinatura <c>v1</c> do cabeçalho
    /// bater, o que cobre a troca de segredo, quando o fornecedor envia mais de uma.
    /// </summary>
    public static SignatureCheck Verify(byte[] key, string? id, string? timestamp, string? signatures, ReadOnlySpan<byte> body,
        DateTimeOffset now, TimeSpan tolerance)
    {
        if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(timestamp) || string.IsNullOrWhiteSpace(signatures))
            return SignatureCheck.MissingHeader;
        if (!long.TryParse(timestamp, NumberStyles.None, CultureInfo.InvariantCulture, out var seconds)
            || seconds > DateTimeOffset.MaxValue.ToUnixTimeSeconds()
            || (now - DateTimeOffset.FromUnixTimeSeconds(seconds)).Duration() > tolerance)
            return SignatureCheck.StaleTimestamp;

        var prefix = Encoding.UTF8.GetBytes($"{id}.{timestamp}.");
        var signed = new byte[prefix.Length + body.Length];
        prefix.CopyTo(signed, 0);
        body.CopyTo(signed.AsSpan(prefix.Length));
        var expected = HMACSHA256.HashData(key, signed);

        foreach (var item in signatures.Split(' ', StringSplitOptions.RemoveEmptyEntries))
        {
            if (!item.StartsWith(VersionPrefix, StringComparison.Ordinal)) continue;
            var candidate = new byte[expected.Length];
            if (Convert.TryFromBase64String(item[VersionPrefix.Length..], candidate, out var written) && written == expected.Length
                && CryptographicOperations.FixedTimeEquals(candidate, expected))
                return SignatureCheck.Valid;
        }
        return SignatureCheck.BadSignature;
    }

    /// <summary>
    /// Lê o corpo bruto da requisição até <paramref name="maxBytes"/>, para a assinatura ser conferida antes de qualquer
    /// leitura do JSON. Acima do limite, devolve nulo sem ler o resto.
    /// </summary>
    public static async Task<byte[]?> ReadBodyAsync(HttpRequest request, int maxBytes, CancellationToken ct)
    {
        if (request.ContentLength > maxBytes) return null;
        using var buffer = new MemoryStream();
        var chunk = new byte[8192];
        int read;
        while ((read = await request.Body.ReadAsync(chunk, ct)) > 0)
        {
            if (buffer.Length + read > maxBytes) return null;
            buffer.Write(chunk, 0, read);
        }
        return buffer.ToArray();
    }
}

