namespace Tests.Architecture.Probes.Outside;

/// <summary>Tipo de um namespace nomeado que nenhum Domain pode usar; existe só para a contraprova da regra do Domain.</summary>
internal static class OutsideDependency
{
    public static int Twice(int value) => value * 2;
}
