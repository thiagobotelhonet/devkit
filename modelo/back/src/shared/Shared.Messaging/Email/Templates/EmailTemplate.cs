using System.Text;
using System.Text.RegularExpressions;

namespace Shared.Messaging.Email.Templates;

/// <summary>
/// Texto com marcadores <c>{{nome}}</c> (ADR-018). Só substituição: sem laço, condição nem inclusão, para
/// que regra não entre no template. Chaves duplas porque o HTML de e-mail tem CSS com <c>{ }</c>.
/// </summary>
internal sealed partial class EmailTemplate
{
    private readonly IReadOnlyList<Segment> segments;

    private EmailTemplate(IReadOnlyList<Segment> segments)
    {
        this.segments = segments;
        Variables = segments.Where(s => s.IsVariable).Select(s => s.Text).ToHashSet(StringComparer.Ordinal);
    }

    /// <summary>Nomes de variável usados no texto.</summary>
    public IReadOnlySet<string> Variables { get; }

    /// <summary>Quantas vezes a variável aparece.</summary>
    public int Occurrences(string variable) => segments.Count(s => s.IsVariable && s.Text == variable);

    /// <summary>
    /// Lê o texto e acrescenta a <paramref name="errors"/> cada marcador inválido, com o arquivo e a linha, nunca o conteúdo.
    /// Qualquer <c>{{</c> que não forme <c>{{nome}}</c> é erro: um marcador mal escrito sairia literal no e-mail.
    /// </summary>
    public static EmailTemplate Parse(string text, string fileName, ICollection<string> errors)
    {
        var segments = new List<Segment>();
        var position = 0;
        while (position < text.Length)
        {
            var open = text.IndexOf("{{", position, StringComparison.Ordinal);
            if (open < 0) break;
            if (open > position) segments.Add(new Segment(text[position..open], IsVariable: false));
            var close = text.IndexOf("}}", open + 2, StringComparison.Ordinal);
            var name = close < 0 ? "" : text[(open + 2)..close].Trim();
            if (close < 0 || !VariableName().IsMatch(name))
            {
                errors.Add($"Marcador inválido em {fileName}, linha {Line(text, open)}.");
                // Sem fechamento, o resto do arquivo não forma outro marcador confiável.
                if (close < 0) return new EmailTemplate(segments);
                position = close + 2;
                continue;
            }
            segments.Add(new Segment(name, IsVariable: true));
            position = close + 2;
        }
        if (position < text.Length) segments.Add(new Segment(text[position..], IsVariable: false));
        return new EmailTemplate(segments);
    }

    /// <summary>
    /// Troca cada variável pelo valor de <paramref name="valueOf"/>, numa passada: o valor nunca é lido de novo como
    /// template, então <c>{{x}}</c> dentro de um valor sai literal.
    /// </summary>
    public string Render(Func<string, string> valueOf)
    {
        var text = new StringBuilder();
        foreach (var segment in segments) text.Append(segment.IsVariable ? valueOf(segment.Text) : segment.Text);
        return text.ToString();
    }

    public static bool IsValidName(string name) => VariableName().IsMatch(name);

    private static int Line(string text, int index) => text.AsSpan(0, index).Count('\n') + 1;

    [GeneratedRegex("^[a-zA-Z][a-zA-Z0-9]*$")]
    private static partial Regex VariableName();

    private sealed record Segment(string Text, bool IsVariable);
}
