namespace Shared.Data;

/// <summary>
/// Aplica a máscara declarada antes de o valor entrar na trilha de auditoria. <b>Mascarar é na gravação, de propósito:</b>
/// o valor inteiro nunca é persistido, então nenhuma leitura o alcança depois, nem a consulta direta ao banco.
/// </summary>
/// <remarks>
/// <para>
/// <b>Existe uma forma de máscara só, e isso é a política, não uma limitação a resolver depois.</b> Ela esconde o
/// começo do valor e revela um sufixo declarado — serve a documento de pessoa jurídica, em que o começo identifica a
/// organização e o fim não. Não há forma que preserve a inicial de um nome nem o domínio de um e-mail, porque dado de
/// pessoa não entra na trilha nem mascarado: máscara parcial de dado pessoal é pseudonimização, não anonimização, e a
/// trilha é append-only, sem caminho de remoção. Quem precisa indicar que um campo pessoal mudou usa o padrão —
/// conteúdo destruído mais o nome do campo —, que cumpre a mesma finalidade sem guardar nada.
/// </para>
/// <para>
/// A máscara é irreversível por construção: substitui caracteres por <c>*</c> e não guarda nada que permita recompor o
/// original. No CNPJ com seis visíveis, o que fica é a filial e os dígitos verificadores; a raiz, que identifica a
/// organização, não fica — e os dígitos verificadores derivam dos doze primeiros, então não ajudam a recompor o que foi
/// escondido.
/// </para>
/// </remarks>
public static class AuditValueMask
{
    /// <summary>Conteúdo que ocupa o lugar do valor não liberado para a trilha.</summary>
    public const string DestroyedContent = "***";

    /// <summary>
    /// O valor com o começo escondido e os últimos <paramref name="visibleSuffix"/> caracteres preservados
    /// (<c>11222333000181</c> com seis visíveis vira <c>********000181</c>), ou <see cref="DestroyedContent"/> quando a
    /// máscara não se aplica ao valor recebido.
    /// </summary>
    /// <param name="visibleSuffix">
    /// Quantos caracteres do fim continuam visíveis. Valor cujo tamanho não passa disso sai inteiro mascarado, nunca em
    /// claro, e o mesmo vale para <c>0</c> ou negativo.
    /// </param>
    /// <param name="value">
    /// O valor a mascarar. O que não é texto, ou é texto vazio, é destruído por inteiro em vez de mascarado pela
    /// metade: uma máscara aplicada a um valor de forma inesperada é o caminho para deixar escapar o que ela devia
    /// esconder.
    /// </param>
    public static object Apply(int visibleSuffix, object value) =>
        value is string text && text.Length > 0
            ? visibleSuffix <= 0 || visibleSuffix >= text.Length
                ? new string('*', text.Length)
                : new string('*', text.Length - visibleSuffix) + text[^visibleSuffix..]
            : DestroyedContent;
}
