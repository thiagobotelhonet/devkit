using System.Globalization;
using System.Text;

namespace Shared.Kernel.Text;

/// <summary>
/// Regras de texto digitado comuns a todos os módulos: gravar, limpar e comparar ou buscar. Só trata texto: o limite de
/// tamanho e o que conta como igual em cada campo ficam com o módulo dono dele.
/// </summary>
public static class TextCleaning
{
    /// <summary>
    /// Quantas vezes a forma de <see cref="NormalizeForSearch"/> pode ser maior que o texto limpo: a decomposição canônica
    /// leva um caractere a até 4, e só sai o que for marca sem espaço. Um caractere fora do BMP, como U+1D160, ocupa 2
    /// unidades UTF-16 e vira 3 code points, nenhum deles marca sem espaço, e o PostgreSQL conta code points no varchar.
    /// Coluna que guarda a forma normalizada de um campo tem o tamanho máximo do campo vezes este número, com folga.
    /// </summary>
    public const int MaxNormalizedGrowth = 4;

    /// <summary>Remove os espaços das pontas e reduz qualquer sequência de espaços (inclusive tab e quebra) a um.</summary>
    public static string Collapse(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var builder = new StringBuilder(text.Length);
        var pendingSpace = false;
        foreach (var c in text.Trim())
        {
            if (char.IsWhiteSpace(c)) { pendingSpace = true; continue; }
            if (pendingSpace) builder.Append(' ');
            builder.Append(c);
            pendingSpace = false;
        }
        return builder.ToString();
    }

    /// <summary>
    /// Forma usada na busca e na comparação: texto limpo por <see cref="Collapse"/>, sem acentos e outros sinais
    /// diacríticos (a cedilha inclusive) e em minúsculas. Letras que não se decompõem em base mais sinal, como "ß", ficam
    /// como estão. A marca sai em qualquer plano, inclusive fora do BMP, e o caractere invisível de formato também (espaço
    /// de largura zero, os de junção, o hífen suave): nenhum deles faz outro nome. A forma pode ficar maior que o texto
    /// limpo, e quem guarda o resultado dimensiona a coluna por <see cref="MaxNormalizedGrowth"/>.
    /// </summary>
    /// <remarks>
    /// Texto com o U+FFFE faz <see cref="string.Normalize()"/> lançar exceção: confira <see cref="IsStorable"/> no
    /// validator antes de normalizar o que veio do cliente.
    /// </remarks>
    public static string NormalizeForSearch(string? text)
    {
        var decomposed = Collapse(text).Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        // Por code point, e não por unidade UTF-16: a marca fora do BMP chega como par de surrogates, que sozinho não é
        // marca.
        foreach (var rune in decomposed.EnumerateRunes())
            if (Rune.GetUnicodeCategory(rune) is not (UnicodeCategory.NonSpacingMark or UnicodeCategory.Format))
                builder.Append(rune.ToString());
        // Limpa os espaços de novo: o caractere de formato que saiu podia separar dois espaços ou ficar na ponta.
        return Collapse(builder.ToString().Normalize(NormalizationForm.FormC)).ToLowerInvariant();
    }

    /// <summary>
    /// Verdadeiro quando o texto pode ser gravado: sem caractere de controle (o NUL é recusado pelo PostgreSQL, com
    /// SqlState 22021), sem surrogate solto (UTF-16 malformado, que o banco e a normalização Unicode recusam) e sem os não
    /// caracteres U+FFFE e U+FFFF (o U+FFFE faz <see cref="string.Normalize()"/> lançar exceção). Recusar no validator
    /// transforma o que seria um 500 num erro de validação do campo.
    /// </summary>
    /// <remarks>
    /// Tab e quebra de linha também são caracteres de controle e são recusados: quem aceita texto com várias linhas
    /// precisa de regra própria.
    /// </remarks>
    /// <exception cref="ArgumentNullException"><paramref name="text"/> é nulo; a obrigatoriedade é regra do campo.</exception>
    public static bool IsStorable(string text)
    {
        ArgumentNullException.ThrowIfNull(text);
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (char.IsHighSurrogate(c) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1])) { i++; continue; }
            if (char.IsSurrogate(c) || char.IsControl(c) || c is '\uFFFE' or '\uFFFF') return false;
        }
        return true;
    }
}
