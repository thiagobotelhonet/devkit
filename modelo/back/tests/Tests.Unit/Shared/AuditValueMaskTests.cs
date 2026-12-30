using Shared.Data;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// A máscara aplicada ao valor antes de ele entrar na trilha de auditoria (ADR-020). O que estes testes protegem é a
/// propriedade que dá sentido à máscara: <b>o que sai não permite recompor o que entrou</b>. Valor de forma inesperada
/// é destruído por inteiro, e não mascarado pela metade.
/// </summary>
public class AuditValueMaskTests
{
    /// <summary>Seis visíveis no CNPJ: a filial e os dígitos verificadores.</summary>
    private const int CnpjVisibleSuffix = 6;

    [Fact]
    public void The_mask_hides_everything_but_the_declared_end()
    {
        var masked = AuditValueMask.Apply(CnpjVisibleSuffix, "11222333000181");

        masked.ShouldBe("********000181");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(14)]
    [InlineData(99)]
    public void A_suffix_that_would_show_the_whole_value_shows_none_of_it(int visibleSuffix)
    {
        var masked = AuditValueMask.Apply(visibleSuffix, "11222333000181");

        masked.ShouldBe("**************");
    }

    [Fact]
    public void A_value_that_is_not_text_is_destroyed_whole()
    {
        AuditValueMask.Apply(CnpjVisibleSuffix, 11222333000181L).ShouldBe(AuditValueMask.DestroyedContent);
    }

    [Fact]
    public void Empty_text_is_destroyed_whole()
    {
        AuditValueMask.Apply(CnpjVisibleSuffix, "").ShouldBe(AuditValueMask.DestroyedContent);
    }

    /// <summary>
    /// O que identifica a empresa é a raiz, e ela não sobrevive à máscara. Os dígitos verificadores, que ficam
    /// visíveis, derivam dos doze primeiros e não ajudam a recompor o que foi escondido.
    /// </summary>
    [Fact]
    public void The_mask_leaves_no_fragment_of_what_identifies_the_holder()
    {
        var masked = (string)AuditValueMask.Apply(CnpjVisibleSuffix, "11222333000181");

        masked.ShouldNotContain("11222333");
        masked.ShouldStartWith("********");
    }
}
