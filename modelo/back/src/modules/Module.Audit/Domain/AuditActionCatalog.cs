using Shared.Contracts.Audit;

namespace Module.Audit.Domain;

/// <summary>
/// As ações de negócio que a leitura da trilha conhece — código, nome em pt-BR e categoria —, montadas na subida da
/// aplicação a partir do que cada módulo dono declarou (ADR-020). É também o conjunto de códigos que o filtro de ação
/// aceita.
/// </summary>
/// <remarks>
/// <para>
/// <b>O catálogo não escolhe nome nem categoria: ele recolhe.</b> Quem descreve a ação é o módulo dono da entidade, ao
/// lado da constante do código, e a composição entrega aqui os descritores declarados. Por isso este tipo não repete
/// valor nenhum dos outros módulos e continua sem conhecê-los, e por isso ele é objeto, não estado
/// estático: o conjunto só existe depois da composição. Continua em <c>Domain/</c> e sem conhecer o container:
/// quem resolve os descritores é <c>AuditModule</c>.
/// </para>
/// <para>
/// <b>Nome e categoria são resolvidos na leitura.</b> A trilha guarda só o código; corrigir um nome corrige também os
/// registros antigos, e nenhuma correção depende de reescrever a trilha, que o papel de runtime não permitiria.
/// </para>
/// <para>
/// A exaustividade é provada por <c>Tests.Unit/Audit/AuditActionCatalogTests</c>, que cruza as constantes
/// <c>*AuditActions</c> dos módulos com o catálogo nos dois sentidos. Que a <b>composição</b> recolha o que cada módulo
/// declarou é provado por <c>Tests.Integration/Audit/AuditActionTests</c>, com o catálogo resolvido do host.
/// </para>
/// </remarks>
public sealed class AuditActionCatalog
{
    private readonly Dictionary<string, AuditActionEntry> _actionsByCode;
    private readonly Dictionary<AuditActionCategory, string[]> _codesByCategory;

    /// <summary>Monta o catálogo com os descritores declarados pelos módulos.</summary>
    /// <exception cref="InvalidOperationException">
    /// Categoria que não é uma de <see cref="AuditActionCategory"/>, ou o mesmo código declarado duas vezes. Nos dois
    /// casos a montagem falha em vez de aceitar a ação pela metade: ela apareceria sem nome ou sem agrupamento, e o
    /// filtro por categoria a esconderia em silêncio. A falha acontece quando o catálogo é resolvido — no mais tarde, na
    /// primeira consulta à trilha —, e a guarda que a impede de chegar ao ambiente é
    /// <c>Tests.Unit/Audit/AuditActionCatalogTests</c>.
    /// </exception>
    public AuditActionCatalog(IEnumerable<AuditActionDescriptor> declared)
    {
        ArgumentNullException.ThrowIfNull(declared);
        _actionsByCode = new Dictionary<string, AuditActionEntry>(StringComparer.Ordinal);
        foreach (var descriptor in declared)
        {
            if (!Enum.TryParse<AuditActionCategory>(descriptor.Category, out var category)
                || !Enum.IsDefined(category))
                throw new InvalidOperationException(
                    $"Ação de negócio {descriptor.Code} declarada com a categoria desconhecida '{descriptor.Category}'.");
            if (!_actionsByCode.TryAdd(descriptor.Code, new AuditActionEntry(descriptor.Name, category)))
                throw new InvalidOperationException($"Ação de negócio declarada duas vezes: {descriptor.Code}.");
        }

        _codesByCategory = _actionsByCode
            .GroupBy(entry => entry.Value.Category)
            .ToDictionary(group => group.Key, group => group.Select(entry => entry.Key).ToArray());
    }

    /// <summary>Todos os códigos de ação declarados, que são os que o filtro de ação aceita.</summary>
    public IReadOnlyCollection<string> Codes => _actionsByCode.Keys;

    /// <summary>Verdadeiro para código de ação declarado por algum módulo.</summary>
    public bool IsKnown(string code) => _actionsByCode.ContainsKey(code);

    /// <summary>
    /// Categoria da ação, ou nulo quando o registro não tem ação (gravado sem declaração, ou antes da coluna existir) ou
    /// quando o código não é mais declarado por nenhum módulo.
    /// </summary>
    public AuditActionCategory? CategoryOf(string? code) =>
        Entry(code) is { } entry ? entry.Category : null;

    /// <summary>Nome em pt-BR da ação. Nulo nos mesmos dois casos de <see cref="CategoryOf"/>.</summary>
    public string? NameOf(string? code) => Entry(code)?.Name;

    /// <summary>
    /// Códigos de ação da categoria, para o filtro comparar no banco. Vazio na categoria declarada sem ação, e então o
    /// filtro devolve resultado vazio.
    /// </summary>
    public IReadOnlyCollection<string> CodesOf(AuditActionCategory category) =>
        _codesByCategory.TryGetValue(category, out var codes) ? codes : [];

    private AuditActionEntry? Entry(string? code) =>
        code is not null && _actionsByCode.TryGetValue(code, out var entry) ? entry : null;

    /// <summary>O que o catálogo guarda de cada ação, já sem o código, que é a chave.</summary>
    private sealed record AuditActionEntry(string Name, AuditActionCategory Category);
}
