using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Shared.Data.Tenancy;
using Shared.Http.Endpoints;
using Shouldly;
using Xunit;

namespace Tests.Architecture;

/// <summary>
/// Classificação obrigatória de cada tabela como dado de tenant ou dado global (ADR-016, item 1), conferida sobre o
/// modelo EF de cada módulo, montado pela fábrica de design, sem conexão com o banco.
/// </summary>
public sealed class TenancyConventionTests
{
    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Every_entity_is_classified_and_tenant_entities_follow_the_rules(Assembly moduleAssembly)
    {
        foreach (var context in DesignTimeContexts(moduleAssembly))
        {
            using (context)
            {
                TenancyModelRules.Violations(context.Model).ShouldBeEmpty(
                    $"{context.GetType().Name} precisa classificar cada entidade com IsTenantData() ou IsGlobalData()");
            }
        }
    }

    [Theory]
    [MemberData(nameof(ArchitectureTestData.Modules), MemberType = typeof(ArchitectureTestData))]
    public void Use_case_requests_never_carry_the_tenant(Assembly moduleAssembly)
    {
        var offenders = moduleAssembly.GetTypes()
            .SelectMany(t => t.GetInterfaces())
            .Where(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IUseCase<,>))
            .Select(i => i.GetGenericArguments()[0])
            .Distinct()
            .Where(request => request.GetProperty("TenantId", BindingFlags.Public | BindingFlags.Instance) is not null)
            .Select(request => request.Name)
            .ToList();

        offenders.ShouldBeEmpty("o tenant vem do contexto da requisição, nunca do corpo nem da rota (ADR-016, item 1)");
    }

    [Fact]
    public void Every_production_module_has_a_design_time_context() =>
        ArchitectureTestData.ModuleAssemblies
            .Where(a => DesignTimeFactories(a).Any())
            .ShouldNotBeEmpty();

    private static IEnumerable<DbContext> DesignTimeContexts(Assembly assembly) =>
        DesignTimeFactories(assembly).Select(factory =>
        {
            var create = factory.GetInterfaces()
                .Single(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IDesignTimeDbContextFactory<>))
                .GetMethod(nameof(IDesignTimeDbContextFactory<DbContext>.CreateDbContext))!;
            return (DbContext)create.Invoke(Activator.CreateInstance(factory, nonPublic: true), [Array.Empty<string>()])!;
        });

    private static IEnumerable<Type> DesignTimeFactories(Assembly assembly) =>
        assembly.GetTypes().Where(t => !t.IsAbstract && t.GetInterfaces()
            .Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IDesignTimeDbContextFactory<>)));
}
