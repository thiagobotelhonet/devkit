using System.Reflection;
using Shared.WebHost.Modules;
namespace Tests.Architecture;
public static class ArchitectureTestData
{
    /// <summary>
    /// Os módulos de produção. Este projeto referencia só eles, de propósito: os módulos de prova de
    /// <c>back/tests/Module.*Probe</c> existem para exercitar comportamento em testes de integração, e as convenções
    /// daqui valem para o código que vai para a imagem da API.
    /// </summary>
    public static readonly IReadOnlyList<IModule> ModuleInstances = ModuleDiscovery.Discover();

    public static readonly Assembly[] ModuleAssemblies = ModuleInstances.Select(m => m.GetType().Assembly).ToArray();
    public static IEnumerable<object[]> Modules => ModuleAssemblies.Select(a => new object[] { a });

    /// <summary>Raiz do repositório, para os testes que leem o código-fonte em vez do assembly.</summary>
    public static string RepositoryRoot { get; } = FindRepositoryRoot();

    private static string FindRepositoryRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "back", "DevkitProduto.slnx")))
                return directory.FullName;
        }

        throw new InvalidOperationException("Raiz do repositório (back/DevkitProduto.slnx) não encontrada a partir do diretório de saída dos testes.");
    }
}
