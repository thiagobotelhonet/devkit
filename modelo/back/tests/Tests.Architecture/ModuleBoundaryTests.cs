using System.Reflection;
using System.Reflection.Emit;
using NetArchTest.Rules;
using Shared.Contracts.Audit;
using Shared.Contracts.Common;
using Shared.Kernel.Results;
using Shouldly;
using Tests.Architecture.Probes.Accepted.Domain;
using Tests.Architecture.Probes.ModuleContracts.Domain;
using Tests.Architecture.Probes.Rejected.Domain;
using Xunit;

namespace Tests.Architecture;

public sealed class ModuleBoundaryTests
{
    private static readonly string[] InfrastructureNamespaces =
    [
        "Microsoft.EntityFrameworkCore",
        "Microsoft.AspNetCore",
        "Npgsql",
        "Shared.Http",
        "Shared.Data",
        "Shared.WebHost",
        "Shared.Messaging",
        "Shared.Observability",
    ];

    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Module_ShouldNotDependOnAnotherModule(Assembly moduleAssembly)
    {
        var ownNamespace = moduleAssembly.GetName().Name!;
        var forbiddenNamespaces = ArchitectureTestData.ModuleAssemblies
            .Select(assembly => assembly.GetName().Name!)
            .Where(moduleNamespace => moduleNamespace != ownNamespace)
            .ToArray();

        var result = Types.InAssembly(moduleAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(forbiddenNamespaces)
            .GetResult();

        AssertSuccess(result, $"{ownNamespace} não pode referenciar diretamente outro Module.*; use Shared.Contracts");
    }

    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Domain_ShouldNotDependOnModuleUseCasesOrShared(Assembly moduleAssembly)
    {
        var moduleNamespace = moduleAssembly.GetName().Name!;
        var result = Types.InAssembly(moduleAssembly)
            .That()
            .ResideInNamespaceStartingWith($"{moduleNamespace}.Domain")
            .ShouldNot()
            .HaveDependencyOnAny($"{moduleNamespace}.UseCases", $"{moduleNamespace}.Shared")
            .GetResult();

        AssertSuccess(result, $"O Domain de {moduleNamespace} deve permanecer independente das camadas externas");
    }

    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Domain_ShouldDependOnlyOnSystemKernelAndContracts(Assembly moduleAssembly)
    {
        var moduleNamespace = moduleAssembly.GetName().Name!;
        var result = DomainDependencies(moduleAssembly, moduleNamespace);

        AssertSuccess(result, $"O Domain de {moduleNamespace} só pode depender de System.*, Shared.Kernel e Shared.Contracts");
    }

    [Fact]
    public void Domain_rule_accepts_what_the_compiler_generates_in_the_global_namespace()
    {
        var result = DomainDependencies(typeof(AcceptedDomainProbe).Assembly, "Tests.Architecture.Probes.Accepted");

        AssertSuccess(result, "Array de constantes e switch de string não são dependência de arquitetura");
    }

    [Fact]
    public void Domain_rule_still_rejects_a_named_namespace_outside_the_allowed_list()
    {
        var result = DomainDependencies(typeof(RejectedDomainProbe).Assembly, "Tests.Architecture.Probes.Rejected");

        result.IsSuccessful.ShouldBeFalse("o namespace global não pode liberar um namespace nomeado");
        (result.FailingTypeNames ?? []).ShouldBe([typeof(RejectedDomainProbe).FullName]);
    }

    /// <summary>
    /// O <c>Shared.Contracts.Modules</c> usa os mesmos namespaces <c>Shared.Contracts.*</c> do <c>Shared.Contracts</c>, e a
    /// regra acima, que compara o prefixo do namespace, não separa os dois. Este confere pelo assembly: tipo do
    /// <c>Shared.Contracts.Modules</c> não entra no Domain (DB-API-08).
    /// </summary>
    /// <remarks>
    /// Fica de fora, só para o próprio módulo, o que está em <see cref="ModuleContractsTheDomainOwns"/>.
    /// </remarks>
    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Domain_ShouldNotDependOnModuleContracts(Assembly moduleAssembly)
    {
        var moduleNamespace = moduleAssembly.GetName().Name!;
        var result = DomainDependencyOnModuleContracts(moduleAssembly, moduleNamespace);

        AssertSuccess(result, $"O Domain de {moduleNamespace} não pode depender de {ModuleContractsAssembly.GetName().Name}");
    }

    [Fact]
    public void Module_contracts_rule_rejects_a_domain_that_uses_a_module_contract()
    {
        var result = DomainDependencyOnModuleContracts(typeof(ModuleContractsDomainProbe).Assembly, "Tests.Architecture.Probes.ModuleContracts");

        result.IsSuccessful.ShouldBeFalse("o Domain que usa um tipo do Shared.Contracts.Modules deve reprovar");
        (result.FailingTypeNames ?? []).ShouldBe([typeof(ModuleContractsDomainProbe).FullName]);
    }

    private static readonly Assembly ModuleContractsAssembly = typeof(AuditActionCategory).Assembly;

    /// <summary>
    /// Contratos que o Domain do módulo dono usa por desenho. O <see cref="AuditActionCategory"/> mora no
    /// <c>Shared.Contracts.Modules</c> para que todo módulo declare a categoria das próprias ações, e o nome de cada
    /// categoria mora no Domain do <c>Module.Audit</c> (DB-API-20). Outro módulo que use o enum fora de <c>nameof</c> reprova.
    /// </summary>
    private static readonly Dictionary<string, Type[]> ModuleContractsTheDomainOwns = new()
    {
        ["Module.Audit"] = [typeof(AuditActionCategory)],
    };

    private static TestResult DomainDependencyOnModuleContracts(Assembly assembly, string moduleNamespace)
    {
        var allowed = ModuleContractsTheDomainOwns.GetValueOrDefault(moduleNamespace) ?? [];
        var moduleContracts = ModuleContractsAssembly.GetTypes()
            .Where(type => type.FullName is not null && !type.FullName.StartsWith('<') && !allowed.Contains(type))
            .Select(type => type.FullName!)
            .ToArray();

        return Types.InAssembly(assembly)
            .That()
            .ResideInNamespaceStartingWith($"{moduleNamespace}.Domain")
            .ShouldNot()
            .HaveDependencyOnAny(moduleContracts)
            .GetResult();
    }

    /// <summary>
    /// Fecha o que a regra do Domain deixa passar ao aceitar o namespace global: um tipo escrito sem namespace no módulo,
    /// no <c>Shared.Kernel</c> ou no <c>Shared.Contracts</c>, que o Domain poderia usar sem acusação.
    /// </summary>
    [Theory]
    [MemberData(nameof(AssembliesTheDomainUses))]
    public void Assembly_the_domain_uses_declares_every_type_in_a_namespace(Assembly assembly) =>
        TopLevelTypesWithoutNamespace(assembly).ShouldBeEmpty(
            $"{assembly.GetName().Name} declara tipo sem namespace, que a regra do Domain aceitaria; declare-o num namespace");

    [Fact]
    public void Namespace_rule_accepts_the_nested_types_the_compiler_generates()
    {
        var assembly = typeof(AcceptedDomainProbe).Assembly;
        // O array de constantes da sonda gera <PrivateImplementationDetails>+__StaticArrayInitTypeSize=N: aninhado e,
        // em reflexão, sem namespace, porque herda o do tipo externo.
        assembly.GetTypes().ShouldContain(t => t.DeclaringType != null && t.Namespace == null
            && t.Name.StartsWith("__StaticArrayInitTypeSize=", StringComparison.Ordinal));

        // O Microsoft.NET.Test.Sdk gera AutoGeneratedProgram sem namespace em todo projeto de teste; não é código de produção.
        TopLevelTypesWithoutNamespace(assembly).Where(name => name != "AutoGeneratedProgram").ShouldBeEmpty();
    }

    [Fact]
    public void Namespace_rule_rejects_a_top_level_type_written_without_namespace()
    {
        // Sonda montada em memória: um tipo sem namespace escrito no código deste projeto reprovaria a própria sonda aceita.
        var assembly = AssemblyBuilder.DefineDynamicAssembly(new AssemblyName("Tests.Architecture.Probes.GlobalNamespace"), AssemblyBuilderAccess.Run);
        var module = assembly.DefineDynamicModule("Probe");
        module.DefineType("GlobalHelper", TypeAttributes.NotPublic | TypeAttributes.Abstract | TypeAttributes.Sealed).CreateType();
        module.DefineType("Tests.Architecture.Probes.Named.NamedHelper", TypeAttributes.NotPublic | TypeAttributes.Abstract | TypeAttributes.Sealed).CreateType();

        TopLevelTypesWithoutNamespace(assembly).ShouldBe(["GlobalHelper"]);
    }

    public static IEnumerable<object[]> AssembliesTheDomainUses =>
        ArchitectureTestData.ModuleAssemblies.Append(typeof(Result).Assembly).Append(typeof(ICurrentUser).Assembly)
            .Select(assembly => new object[] { assembly });

    /// <summary>
    /// Tipos de topo sem namespace, fora os que o compilador gera com nome iniciado por <c>&lt;</c> (como
    /// <c>&lt;PrivateImplementationDetails&gt;</c> e os tipos anônimos). Só os de topo: os aninhados herdam o namespace do
    /// tipo externo, e o compilador aninha em <c>&lt;PrivateImplementationDetails&gt;</c> tipos sem <c>&lt;</c> no nome.
    /// </summary>
    private static string[] TopLevelTypesWithoutNamespace(Assembly assembly) =>
        assembly.GetTypes()
            .Where(t => t.DeclaringType is null && string.IsNullOrEmpty(t.Namespace) && !t.Name.StartsWith('<'))
            .Select(t => t.Name)
            .ToArray();

    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Domain_ShouldNotDependOnInfrastructure(Assembly moduleAssembly)
    {
        var moduleNamespace = moduleAssembly.GetName().Name!;
        var result = Types.InAssembly(moduleAssembly)
            .That()
            .ResideInNamespaceStartingWith($"{moduleNamespace}.Domain")
            .ShouldNot()
            .HaveDependencyOnAny(InfrastructureNamespaces)
            .GetResult();

        AssertSuccess(result, $"O Domain de {moduleNamespace} não pode conhecer EF Core, ASP.NET Core nem a infraestrutura de Shared.*");
    }

    [Fact]
    public void Kernel_ShouldNotDependOnAspNetCoreOrEntityFramework()
    {
        var kernel = typeof(Result).Assembly;
        var forbidden = new[] { "Microsoft.AspNetCore", "Microsoft.EntityFrameworkCore", "Npgsql" };

        var references = kernel.GetReferencedAssemblies()
            .Select(reference => reference.Name!)
            .Where(name => forbidden.Any(prefix => name.StartsWith(prefix, StringComparison.Ordinal)))
            .ToArray();
        references.ShouldBeEmpty("Shared.Kernel não pode referenciar ASP.NET Core nem EF Core");

        var result = Types.InAssembly(kernel)
            .ShouldNot()
            .HaveDependencyOnAny(InfrastructureNamespaces)
            .GetResult();
        AssertSuccess(result, "Shared.Kernel não pode depender de infraestrutura");
    }

    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Module_ShouldNotDeclareRepository(Assembly moduleAssembly)
    {
        var result = Types.InAssembly(moduleAssembly)
            .That()
            .AreClasses()
            .Should()
            .NotHaveNameMatching(".*Repository.*")
            .GetResult();

        AssertSuccess(result, "O acesso a dados deve usar o DbContext diretamente, sem repositórios");
    }

    /// <summary>
    /// E-mail é efeito externo: um comando pode ser reexecutado do zero, então o envio fica num handler de evento, depois
    /// do commit (ADR-018).
    /// </summary>
    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void UseCases_ShouldNotSendEmail(Assembly moduleAssembly)
    {
        var moduleNamespace = moduleAssembly.GetName().Name!;
        var result = Types.InAssembly(moduleAssembly)
            .That()
            .ResideInNamespaceStartingWith($"{moduleNamespace}.UseCases")
            .ShouldNot()
            .HaveDependencyOn("Shared.Messaging.Email")
            .GetResult();

        AssertSuccess(result, "Caso de uso não envia e-mail; grave um evento e envie pelo IEmailSender num handler da Inbox");
    }

    /// <summary>
    /// Os tipos de <c>{moduleNamespace}.Domain</c> só dependem de <c>System.*</c>,
    /// <c>Shared.Kernel</c>, <c>Shared.Contracts</c> e do próprio Domain.
    /// </summary>
    private static TestResult DomainDependencies(Assembly assembly, string moduleNamespace) =>
        Types.InAssembly(assembly)
            .That()
            .ResideInNamespaceStartingWith($"{moduleNamespace}.Domain")
            .Should()
            // O rastreador do Coverlet é injetado nos assemblies quando a suíte coleta cobertura, como no CI.
            // "" é o namespace global, onde o compilador gera <PrivateImplementationDetails> para array de constantes e
            // switch de string. Ele não libera nenhum namespace nomeado (Domain_rule_still_rejects_a_named_namespace_outside_the_allowed_list
            // prova). Um tipo escrito sem namespace também passaria aqui; Assembly_the_domain_uses_declares_every_type_in_a_namespace
            // o recusa no módulo, no Shared.Kernel e no Shared.Contracts.
            .OnlyHaveDependenciesOn("System", "Shared.Kernel", "Shared.Contracts", $"{moduleNamespace}.Domain", "Coverlet.Core.Instrumentation", "")
            .GetResult();

    private static void AssertSuccess(TestResult result, string rule) =>
        result.IsSuccessful.ShouldBeTrue(
            $"{rule}. Tipos em violação: {string.Join(", ", result.FailingTypeNames ?? [])}");
}
