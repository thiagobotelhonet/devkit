using Tests.Architecture.Probes.Outside;

namespace Tests.Architecture.Probes.Rejected.Domain;

/// <summary>
/// Domain de sonda que depende de um namespace nomeado fora da lista permitida e também usa array de constantes, que
/// gera <c>&lt;PrivateImplementationDetails&gt;</c>. A regra precisa continuar reprovando este tipo: aceitar o namespace
/// global não pode liberar nenhum namespace nomeado.
/// </summary>
internal static class RejectedDomainProbe
{
    private static readonly int[] Codes = [31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42];

    public static int CodeAt(int index) => OutsideDependency.Twice(Codes[index]);
}

/// <summary>Vizinho que só usa o que o compilador gera: não pode aparecer entre os tipos em violação.</summary>
internal static class CompliantNeighbourProbe
{
    private static readonly int[] Codes = [51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62];

    public static int CodeAt(int index) => Codes[index];
}
