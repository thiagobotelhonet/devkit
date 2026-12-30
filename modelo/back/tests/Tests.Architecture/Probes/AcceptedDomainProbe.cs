namespace Tests.Architecture.Probes.Accepted.Domain;

/// <summary>
/// Domain de sonda que só depende de <c>System.*</c>, mas usa o que faz o compilador gerar o tipo
/// <c>&lt;PrivateImplementationDetails&gt;</c> no namespace global: array de constantes e switch de string com muitos casos.
/// A regra do Domain precisa aceitá-lo, ou o primeiro Domain de negócio com uma lista de códigos reprova sem violar nada.
/// </summary>
internal static class AcceptedDomainProbe
{
    private static readonly int[] Codes = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

    public static int CodeAt(int index) => Codes[index];

    public static int Weight(string status) => status switch
    {
        "draft" => 1,
        "submitted" => 2,
        "approved" => 3,
        "rejected" => 4,
        "cancelled" => 5,
        "archived" => 6,
        "suspended" => 7,
        "reopened" => 8,
        "expired" => 9,
        _ => 0,
    };
}
