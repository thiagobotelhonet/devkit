using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Hosting;
using Module.ModuleName.Domain;
using Shared.Contracts.Audit;
using Shared.Data;
using Shared.Http.Endpoints;
using Shared.WebHost;
using Shared.WebHost.Modules;

namespace Module.ModuleName.Shared;

/// <summary>
/// Ponto de entrada do módulo ModuleName: contexto no schema próprio, ações de negócio da trilha, casos de uso (com a
/// policy de cada um, pela mesma varredura), validators e endpoints em <c>api/v1/module-route</c>.
/// </summary>
public sealed class ModuleNameModule : IModule
{
    public string Name => ModuleNameDbContext.SchemaName;

#if (business)
    /// <summary>
    /// Negócio: atende o tenant cliente por telas. Cada caso de uso declara a tela com <c>[Screen]</c>, a policy consulta
    /// <c>ScreenAccessRule</c> e o endpoint exige o tenant (DB-API-21 e DB-API-16).
    /// </summary>
    public ModuleKind Kind => ModuleKind.Business;
#else
    /// <summary>Plataforma: atende quem administra o produto. Nenhum caso de uso declara tela (DB-API-21).</summary>
    public ModuleKind Kind => ModuleKind.Platform;
#endif

    public string RoutePrefix => "module-route";

    public string Description => """
        Descreva aqui, em pt-BR, o que o módulo resolve, as regras principais e os eventos que publica.
        """;

    public void ConfigureServices(IHostApplicationBuilder builder)
    {
        builder.AddModuleDbContext<ModuleNameDbContext>(ModuleNameDbContext.SchemaName);
        builder.Services.AddAuditActions(ModuleNameAuditActions.All);
        builder.Services.AddUseCasesFromAssembly(typeof(ModuleNameModule).Assembly, ModuleNameTelemetry.Instance);
        builder.Services.AddModuleValidators(typeof(ModuleNameModule).Assembly);
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) =>
        endpoints.MapModuleGroup(RoutePrefix, Name).MapEndpointsFromAssembly(typeof(ModuleNameModule).Assembly);
}
