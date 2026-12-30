using System.Reflection;
using Shared.Http.Endpoints;
using Shouldly;
using Xunit;

namespace Tests.Architecture;

/// <summary>
/// A ação de negócio da trilha é declarada pela escrita que a origina (ADR-020). Nem toda escrita precisa declarar,
/// então o papel destes testes é tornar a lacuna visível e deliberada: quem acrescentar um <c>[Command]</c> sem ação
/// decide isso por escrito, na lista abaixo, em vez de descobrir depois que o registro saiu sem ação.
/// </summary>
/// <remarks>
/// A leitura é do código-fonte, e não dos assemblies: a chamada a <c>IAuditActionScope.Declare</c> está no corpo de um
/// método assíncrono, que o compilador transforma em máquina de estados, e a dependência declarada no construtor não
/// prova uso. O custo é a dependência do arquivo ter o nome do tipo, que é a convenção do projeto.
/// </remarks>
public sealed class AuditActionDeclarationTests
{
    /// <summary>
    /// Casos de uso <c>[Command]</c> que gravam sem declarar ação de negócio:
    /// <list type="bullet">
    /// <item><c>RecordAccessDenialUseCase</c>: a recusa <b>tem</b> ação de negócio (<c>audit.access-denied</c>), mas não a
    /// declara no escopo. O escopo existe para o interceptor da trilha copiar a ação para o evento, e o módulo de
    /// auditoria não se auto-audita (<c>AuditDbContext.AuditChangesEnabled</c> é falso): declarar ali não produziria
    /// registro nenhum. A recusa grava o próprio registro com <c>AuditRecord.ForAccessDenial</c>, e é
    /// <c>Tests.Integration/Audit/AccessDenialTests</c> que prova a ação na trilha.</item>
    /// </list>
    /// </summary>
    private static readonly string[] CommandsWithoutBusinessAction =
    [
        "RecordAccessDenialUseCase",
    ];

    private const string DeclarationCall = ".Declare(";

    /// <summary>Gravação que passa pelo interceptor da trilha, e por isso precisa estar sob a declaração.</summary>
    private static readonly string[] SaveCalls = ["SaveChangesAsync(", "SaveChanges("];

    [Fact]
    public void Commands_without_a_declared_business_action_are_exactly_the_allowed_ones()
    {
        var undeclared = CommandUseCases()
            .Where(useCase => !useCase.Lines.Any(line => line.Contains(DeclarationCall, StringComparison.Ordinal)))
            .Select(useCase => useCase.Name)
            .Order(StringComparer.Ordinal)
            .ToList();

        // A igualdade vale nos dois sentidos de propósito: [Command] novo sem ação reprova, e entrada que passou a
        // declarar (ou deixou de existir) também, para a lista não guardar motivo que já não se aplica.
        undeclared.ShouldBe(CommandsWithoutBusinessAction.Order(StringComparer.Ordinal).ToList(),
            "A lista de [Command] sem ação de negócio mudou. Se a escrita nova é uma ação de negócio, declare-a com "
            + "IAuditActionScope.Declare; se não é, acrescente o tipo a CommandsWithoutBusinessAction com o motivo.");
    }

    /// <summary>
    /// O caso perigoso não é a escrita que não declara nada: é a que declara e tem um caminho de gravação fora do
    /// alcance da declaração. Duas condições, conferidas em todo arquivo que declara, garantem o alcance:
    /// a declaração usa <c>using var</c> no corpo do método (e não um bloco <c>using (…)</c> nem um bloco interno, que
    /// terminariam antes do fim do método), e nenhuma gravação do arquivo vem antes da primeira declaração. Uma
    /// declaração seguinte, também <c>using var</c>, troca a ação das gravações que vêm depois dela, quando a operação
    /// reúne duas ações de negócio (ADR-020, "Uma ação por gravação"): as anteriores já saíram com a primeira, então
    /// nenhuma gravação fica sem ação.
    /// </summary>
    /// <remarks>
    /// O que isto NÃO prova: gravação feita por outro tipo chamado pelo caso de uso, que teria o próprio arquivo e o
    /// próprio fluxo. Provar isso exigiria seguir a cadeia de chamadas, e o fluxo assíncrono do <c>AsyncLocal</c> torna
    /// a conclusão estática insegura — a declaração acompanha o fluxo, então uma chamada direta é coberta e uma tarefa
    /// disparada sem <c>await</c> não é. Hoje toda gravação que declara mora no próprio arquivo.
    /// </remarks>
    [Fact]
    public void Declarations_cover_every_write_of_the_file_that_declares()
    {
        var violations = new List<string>();
        foreach (var (path, lines) in SourceFilesThatDeclare())
        {
            var declarations = lines.Index().Where(l => l.Item.Contains(DeclarationCall, StringComparison.Ordinal)).ToList();
            var firstSave = lines.Index().Where(l => SaveCalls.Any(call => l.Item.Contains(call, StringComparison.Ordinal)))
                .Select(l => l.Index).DefaultIfEmpty(int.MaxValue).Min();

            foreach (var (number, line) in declarations)
            {
                if (!IsMethodScopedUsing(line))
                    violations.Add($"{path}:{number + 1}: a declaração precisa ser um 'using var' no corpo do método");
            }

            if (declarations.Count > 0 && declarations[0].Index > firstSave)
                violations.Add($"{path}:{declarations[0].Index + 1}: gravação em {path}:{firstSave + 1} acontece antes da declaração");
        }

        violations.ShouldBeEmpty("Declaração de ação de negócio que não alcança todas as gravações do arquivo");
    }

    /// <summary>
    /// Indentação de oito espaços é o corpo de um método de classe de topo, que é a forma de toda declaração do projeto:
    /// o escopo vale até o fim do método. Qualquer outra posição — bloco interno, classe aninhada, bloco
    /// <c>using (…)</c> — reprova e pede revisão, em vez de ser aceita por aproximação.
    /// </summary>
    private static bool IsMethodScopedUsing(string line) => line.StartsWith("        using var ", StringComparison.Ordinal);

    private static IEnumerable<(string Path, string[] Lines)> SourceFilesThatDeclare() =>
        ModuleSourceFiles()
            .Select(path => (Path: Path.GetRelativePath(ArchitectureTestData.RepositoryRoot, path), Lines: File.ReadAllLines(path)))
            .Where(file => file.Lines.Any(line => line.Contains(DeclarationCall, StringComparison.Ordinal)));

    /// <summary>Casos de uso marcados com <c>[Command]</c>, com o código-fonte do arquivo de mesmo nome do tipo.</summary>
    private static IEnumerable<(string Name, string[] Lines)> CommandUseCases()
    {
        var sources = ModuleSourceFiles().ToLookup(path => Path.GetFileNameWithoutExtension(path), StringComparer.Ordinal);
        foreach (var type in ArchitectureTestData.ModuleAssemblies.SelectMany(a => a.GetTypes())
            .Where(t => t.GetCustomAttribute<CommandAttribute>() is not null))
        {
            var files = sources[type.Name].ToList();
            files.Count.ShouldBe(1, $"{type.Name} tem [Command] e precisa de exatamente um {type.Name}.cs em back/src/modules");
            yield return (type.Name, File.ReadAllLines(files[0]));
        }
    }

    private static IEnumerable<string> ModuleSourceFiles() =>
        Directory.EnumerateFiles(Path.Combine(ArchitectureTestData.RepositoryRoot, "back", "src", "modules"), "*.cs",
                SearchOption.AllDirectories)
            .Where(path => !path.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.Ordinal)
                && !path.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.Ordinal)
                && !path.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.Ordinal));
}
