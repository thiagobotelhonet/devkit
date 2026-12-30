using Shared.Kernel.Text;
using Shouldly;

namespace Tests.Unit.Shared;

public sealed class TextCleaningTests
{
    [Theory]
    [InlineData("")]
    [InlineData("Maria da Conceição")]
    [InlineData("maria@example.test")]
    [InlineData("federated|opaque/subject")]
    [InlineData("Ação ß ﬁ ½")]
    [InlineData("Toco\U0001F600")]
    [InlineData("To\u200Bco")]
    public void IsStorable_accepts_text_the_database_stores(string text) =>
        TextCleaning.IsStorable(text).ShouldBeTrue();

    /// <summary>O NUL é recusado pelo PostgreSQL (22021); sem esta recusa, o campo vira 500 em vez de erro de validação.</summary>
    [Theory]
    [InlineData("Maria\0")]
    [InlineData("\0")]
    [InlineData("Ma\u0001ria")]
    [InlineData("Maria\u007F")]
    [InlineData("Maria\u0085")]
    [InlineData("Maria\tSilva")]
    [InlineData("Maria\nSilva")]
    public void IsStorable_rejects_control_characters(string text) =>
        TextCleaning.IsStorable(text).ShouldBeFalse();

    /// <summary>
    /// UTF-16 malformado: o par só é aceito completo e na ordem certa. Os textos ficam no corpo do teste porque, num
    /// atributo, o compilador grava a string em UTF-8 e troca o surrogate solto por U+FFFD.
    /// </summary>
    [Fact]
    public void IsStorable_rejects_lone_surrogates()
    {
        string[] malformed = ["Maria\uD83D", "\uDE00Maria", "Ma\uDE00\uD83Dria"];

        malformed.ShouldAllBe(text => !TextCleaning.IsStorable(text));
    }

    /// <summary>O U+FFFE é o único caractere que faz a normalização do .NET lançar exceção; o U+FFFF vai junto.</summary>
    [Theory]
    [InlineData("Maria\uFFFE")]
    [InlineData("Maria\uFFFF")]
    public void IsStorable_rejects_the_noncharacters_that_break_normalization(string text) =>
        TextCleaning.IsStorable(text).ShouldBeFalse();

    [Fact]
    public void IsStorable_leaves_the_required_rule_to_the_field() =>
        Should.Throw<ArgumentNullException>(() => TextCleaning.IsStorable(null!));

    [Theory]
    [InlineData(null, "")]
    [InlineData("   ", "")]
    [InlineData("  Avenida   Paulista ", "Avenida Paulista")]
    [InlineData("Bela\tVista\r\n Sul", "Bela Vista Sul")]
    [InlineData("São Paulo", "São Paulo")]
    public void Collapse_trims_and_reduces_any_whitespace_run_to_one_space(string? input, string expected) =>
        TextCleaning.Collapse(input).ShouldBe(expected);

    [Theory]
    [InlineData(null, "")]
    [InlineData("  Transportes  SÃO João ", "transportes sao joao")]
    [InlineData("Ação\tLogística", "acao logistica")]
    [InlineData("EUCATEX S.A.", "eucatex s.a.")]
    [InlineData("Straße", "straße")]
    public void NormalizeForSearch_cleans_spaces_removes_accents_and_lowercases(string? input, string expected) =>
        TextCleaning.NormalizeForSearch(input).ShouldBe(expected);

    /// <summary>Marca sem espaço fora do BMP também sai, como as do BMP: um seletor de variação invisível não faz outro nome.</summary>
    [Theory]
    [InlineData("Toco\U000E0100")]
    [InlineData("To\U0001D167co")]
    public void NormalizeForSearch_removes_marks_outside_the_basic_plane(string input) =>
        TextCleaning.NormalizeForSearch(input).ShouldBe("toco");

    /// <summary>
    /// Caractere invisível de formato (categoria Cf) também sai: espaço de largura zero, os de junção, o hífen suave e o
    /// BOM não fazem de "Toco" outro nome.
    /// </summary>
    [Theory]
    [InlineData("Toco\u200B")]
    [InlineData("To\u200Cco")]
    [InlineData("To\u200Dco")]
    [InlineData("\u2060Toco")]
    [InlineData("To\u00ADco")]
    [InlineData("\uFEFFToco")]
    [InlineData("Toco \u200B")]
    public void NormalizeForSearch_removes_invisible_format_characters(string input) =>
        TextCleaning.NormalizeForSearch(input).ShouldBe("toco");

    /// <summary>O caractere de formato entre dois espaços não deixa espaço duplo na forma normalizada.</summary>
    [Fact]
    public void NormalizeForSearch_collapses_the_spaces_a_format_character_separated() =>
        TextCleaning.NormalizeForSearch("Carreta \u200B LS").ShouldBe("carreta ls");

    /// <summary>A forma normalizada cabe na coluna dimensionada pelo crescimento máximo, inclusive fora do BMP.</summary>
    [Theory]
    [InlineData("\U0001D160")]
    [InlineData("\u01C5")]
    public void NormalizeForSearch_grows_at_most_by_the_declared_factor(string input) =>
        TextCleaning.NormalizeForSearch(input).EnumerateRunes().Count()
            .ShouldBeLessThanOrEqualTo(TextCleaning.MaxNormalizedGrowth * input.EnumerateRunes().Count());
}
