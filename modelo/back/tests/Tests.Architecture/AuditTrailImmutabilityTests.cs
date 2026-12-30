using System.Reflection;
using System.Text.RegularExpressions;
using Module.Audit.Domain;
using Module.Audit.Shared;
using Shared.Http.Endpoints;
using Shared.Kernel.Entities;
using Shouldly;
using Xunit;

namespace Tests.Architecture;

/// <summary>
/// A trilha de auditoria é append-only (ADR-020) — nenhuma rota altera nem exclui registro, e uma correção nasce como
/// registro novo. Três fatos sustentam isso, e cada um fecha uma porta diferente:
/// <list type="number">
/// <item>os verbos das rotas do módulo, que recusam <c>PUT</c>, <c>PATCH</c> e <c>DELETE</c> e exigem que toda escrita
/// esteja declarada em <see cref="AllowedWrites"/> (hoje nenhuma);</item>
/// <item>a ausência, no código do módulo, de qualquer chamada que altere ou apague linha da trilha — é o que impede um
/// <c>GET</c> de fazer o que o verbo não anuncia;</item>
/// <item>o tipo da trilha, sem escritor público, que é o que torna a alteração impossível por engano a partir de
/// qualquer caminho dentro do próprio módulo.</item>
/// </list>
/// A quarta porta é o banco, e fica em <c>Tests.Integration/Audit/AuditImmutabilityTests</c>: o papel de runtime só tem
/// <c>SELECT, INSERT</c> nas tabelas da trilha.
/// </summary>
/// <remarks>
/// <para>
/// O escopo é o <c>Module.Audit</c>, e não os módulos todos, porque <see cref="AuditRecord"/> e o <c>AuditDbContext</c>
/// moram nele e nenhum outro módulo pode referenciá-lo (regra provada em
/// <see cref="ModuleBoundaryTests.Module_ShouldNotDependOnAnotherModule"/>). O <c>Shared.*</c> é genérico e não conhece
/// o tipo: o interceptor da trilha publica <c>EntityChanged</c>, e quem insere é o handler deste módulo.
/// </para>
/// <para>
/// Os dois primeiros fatos leem o código-fonte, como <see cref="AuditActionDeclarationTests"/>, porque é no corpo de um
/// método estático que o verbo e a rota são declarados e o assembly não os expõe sem construir o pipeline HTTP. O custo
/// é a dependência de o arquivo ter o nome do tipo, que é a convenção do projeto, e é conferida abaixo.
/// </para>
/// </remarks>
public sealed class AuditTrailImmutabilityTests
{
    /// <summary>
    /// As rotas de escrita do módulo. Hoje nenhuma: o acesso negado é gravado fora de rota, pelo registrador chamado do
    /// pipeline de autorização. Uma escrita nova só cabe aqui se acrescentar registro, nunca alterar.
    /// </summary>
    private static readonly string[] AllowedWrites = [];

    /// <summary>
    /// Chamadas que alteram ou apagam linha, pelo rastreador do EF ou por SQL. <c>ExecuteUpdate</c> e
    /// <c>ExecuteDelete</c> entram mesmo sendo infraestrutura legítima no <c>Shared.Data</c>: na
    /// trilha, nenhuma das duas tem uso defensável.
    /// </summary>
    private static readonly string[] MutationCalls =
    [
        ".Update(", ".UpdateRange(", ".Remove(", ".RemoveRange(", "ExecuteUpdate", "ExecuteDelete",
        "EntityState.Modified", "EntityState.Deleted", "DELETE FROM", "TRUNCATE", "UPDATE \"",
    ];

    /// <summary>
    /// Mapeamento de rota no corpo de <c>IEndpoint.Map</c>. O nome do parâmetro é <c>group</c> em todo o projeto, e é o que
    /// o contrato <see cref="IEndpoint"/> entrega; a rota é opcional no padrão de propósito, para que uma forma que não
    /// traga literal ainda assim seja vista e julgada.
    /// </summary>
    private static readonly Regex Mapping =
        new("""group\.Map(?<verb>[A-Za-z]+)\(\s*(?:"(?<route>[^"]*)")?""", RegexOptions.Compiled);

    [Fact]
    public void Audit_routes_only_read_except_the_declared_export()
    {
        var writes = new List<string>();
        var withoutMapping = new List<string>();
        foreach (var (path, lines) in EndpointSources())
        {
            var mappings = 0;
            foreach (var (number, line) in lines.Index())
            {
                foreach (var mapping in Mapping.Matches(line).Cast<Match>())
                {
                    mappings++;
                    var verb = mapping.Groups["verb"].Value;
                    var route = mapping.Groups["route"].Success ? mapping.Groups["route"].Value : "<rota não literal>";
                    if (verb != "Get") writes.Add($"Map{verb}(\"{route}\")");
                }
            }

            if (mappings == 0) withoutMapping.Add(path);
        }

        // Endpoint sem mapeamento reconhecido reprova em vez de ser ignorado: é por aí que uma escrita entraria sem
        // aparecer na lista — por um auxiliar, por MapMethods ou por um grupo aninhado.
        withoutMapping.ShouldBeEmpty("Endpoint da trilha sem nenhuma chamada group.Map… reconhecida; a imutabilidade "
            + "não pode ser conferida nessa forma de mapeamento. Mapeie a rota no próprio Map ou ajuste este teste.");

        // A igualdade vale nos dois sentidos: rota de escrita nova reprova, e entrada que já não existe também.
        writes.Order(StringComparer.Ordinal).ToList().ShouldBe(AllowedWrites.Order(StringComparer.Ordinal).ToList(),
            "As rotas de escrita da trilha mudaram. A trilha só admite escrita que acrescente registro: PUT, PATCH e "
            + "DELETE não têm lugar aqui, e um POST novo entra em AllowedWrites junto com o motivo.");
    }

    [Fact]
    public void Audit_module_has_no_code_that_changes_or_deletes_a_record()
    {
        var violations = ModuleSourceFiles()
            .SelectMany(file => file.Lines.Index().Select(line => (file.Path, Number: line.Index + 1, Text: line.Item)))
            .Where(line => !line.Text.TrimStart().StartsWith("//", StringComparison.Ordinal))
            .SelectMany(line => MutationCalls.Where(call => line.Text.Contains(call, StringComparison.Ordinal))
                .Select(call => $"{line.Path}:{line.Number}: {call}"))
            .ToList();

        violations.ShouldBeEmpty("O módulo da trilha não altera nem apaga registro: a trilha é append-only (ADR-020), "
            + "e uma correção entra como registro novo.");
    }

    [Theory]
    [InlineData(typeof(AuditRecord))]
    [InlineData(typeof(TenantAuditRecord))]
    public void Audit_record_has_no_public_writer(Type record)
    {
        typeof(IImmutableRecord).IsAssignableFrom(record)
            .ShouldBeTrue($"{record.Name} precisa de {nameof(IImmutableRecord)}: é dele que o job de privilégios "
                + "deduz o GRANT restrito a SELECT, INSERT (RuntimeDatabasePrivileges).");

        record.GetProperties().Where(property => property.SetMethod is { IsPublic: true })
            .Select(property => property.Name).ToList()
            .ShouldBeEmpty($"Propriedade de {record.Name} com setter público abre caminho de alteração");

        record.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .Where(method => !method.IsSpecialName).Select(method => method.Name).ToList()
            .ShouldBeEmpty($"{record.Name} só expõe as fábricas estáticas; método de instância público seria o "
                + "caminho para alterar um registro já gravado");
    }

    /// <summary>Código-fonte dos <see cref="IEndpoint"/> do módulo, pelo arquivo de mesmo nome do tipo.</summary>
    private static IEnumerable<(string Path, string[] Lines)> EndpointSources()
    {
        var sources = ModuleSourceFiles().ToLookup(file => Path.GetFileNameWithoutExtension(file.Path), StringComparer.Ordinal);
        var endpoints = typeof(AuditModule).Assembly.GetTypes()
            .Where(type => type is { IsClass: true, IsAbstract: false } && typeof(IEndpoint).IsAssignableFrom(type))
            .ToList();
        endpoints.ShouldNotBeEmpty("Nenhum endpoint encontrado no módulo da trilha; o teste não conferiria nada");

        foreach (var endpoint in endpoints)
        {
            var files = sources[endpoint.Name].ToList();
            files.Count.ShouldBe(1, $"{endpoint.Name} precisa de exatamente um {endpoint.Name}.cs em back/src/modules/Module.Audit");
            yield return files[0];
        }
    }

    private static List<(string Path, string[] Lines)> ModuleSourceFiles() =>
        Directory.EnumerateFiles(Path.Combine(ArchitectureTestData.RepositoryRoot, "back", "src", "modules", "Module.Audit"),
                "*.cs", SearchOption.AllDirectories)
            .Where(path => !path.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}", StringComparison.Ordinal)
                && !path.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.Ordinal)
                // As migrações criam e alteram a tabela: é o esquema, não o registro.
                && !path.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}", StringComparison.Ordinal))
            .Select(path => (Path: Path.GetRelativePath(ArchitectureTestData.RepositoryRoot, path), Lines: File.ReadAllLines(path)))
            .ToList();
}
