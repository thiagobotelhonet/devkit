using Shouldly;
using Xunit;

namespace Tests.Architecture;

/// <summary>
/// Nenhum nome de empresa ou de produto fica no código da API (DB-API-22): marca, nome do produto, URLs e textos de
/// e-mail vêm da configuração de cada ambiente (Compose, <c>infra/</c>) ou dos templates de e-mail, para outra marca não
/// exigir mudança de código. O escopo são os arquivos <c>.cs</c> e <c>.json</c> de <c>back/src</c>, inclusive os
/// <c>appsettings</c>.
/// </summary>
public sealed class BrandNeutralityTests
{
    /// <summary>
    /// O nome do produto nas formas que o projeto usa: o namespace, o nome sem separador, com hífen, com sublinhado e o
    /// nome exibido. A busca ignora maiúsculas, o que cobre também o camelCase e a constante. Acrescente o nome da empresa
    /// dona do produto, o dos clientes e o dos parceiros quando entrarem.
    /// </summary>
    private static readonly string[] CompanyNames = new[] { "DevkitProduto", "devkitproduto", "devkit-produto", "devkit_produto", "Devkit Produto" }
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .ToArray();

    private static readonly string[] ScannedExtensions = [".cs", ".json"];

    private static readonly string[] BuildOutputDirectories = ["bin", "obj"];

    [Fact]
    public void ProductionCode_ShouldNotContainCompanyNames()
    {
        var sourceRoot = Path.Combine(ArchitectureTestData.RepositoryRoot, "back", "src");

        var occurrences = Occurrences(sourceRoot);

        occurrences.ShouldBeEmpty("Nome de empresa ou de produto no código da API; mova para a configuração do ambiente");
    }

    [Fact]
    public void Scan_reports_file_and_line_and_skips_build_output()
    {
        var root = Directory.CreateTempSubdirectory("brand-neutrality-").FullName;
        try
        {
            File.WriteAllText(Path.Combine(root, "Program.cs"), $"// ok\nvar name = \"{CompanyNames[0].ToUpperInvariant()}.Api\";\n");
            File.WriteAllText(Path.Combine(root, "appsettings.json"), "{ \"Audience\": \"\" }");
            File.WriteAllText(Path.Combine(root, "notes.md"), CompanyNames[0]);
            Directory.CreateDirectory(Path.Combine(root, "obj"));
            File.WriteAllText(Path.Combine(root, "obj", "Generated.cs"), CompanyNames[0]);

            Occurrences(root).ShouldBe([$"Program.cs:2"]);
        }
        finally
        {
            Directory.Delete(root, recursive: true);
        }
    }

    private static List<string> Occurrences(string sourceRoot) =>
        EnumerateSourceFiles(sourceRoot)
            .SelectMany(path => File.ReadLines(path).Select((line, index) => (path, line, number: index + 1)))
            .Where(entry => CompanyNames.Any(name => entry.line.Contains(name, StringComparison.OrdinalIgnoreCase)))
            .Select(entry => $"{Path.GetRelativePath(sourceRoot, entry.path)}:{entry.number}")
            .ToList();

    // Poda bin/ e obj/ na descida, em vez de enumerar a saída de build e descartá-la depois.
    private static IEnumerable<string> EnumerateSourceFiles(string directory)
    {
        var files = Directory.EnumerateFiles(directory)
            .Where(path => ScannedExtensions.Contains(Path.GetExtension(path), StringComparer.OrdinalIgnoreCase));

        var nested = Directory.EnumerateDirectories(directory)
            .Where(path => !BuildOutputDirectories.Contains(Path.GetFileName(path), StringComparer.OrdinalIgnoreCase))
            .SelectMany(EnumerateSourceFiles);

        return files.Concat(nested);
    }
}
