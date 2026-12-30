using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Shared.Contracts.Authorization;
using Shared.Data;
using Shared.Http.Endpoints;
using Shared.Observability.Telemetry;
using Shared.WebHost;
using Shared.WebHost.Modules;

namespace Module.AuthorizationProbe.Shared;

/// <summary>
/// Módulo de prova da autorização por tela (ADR-021). É o único módulo declarado como de negócio enquanto o Devkit Produto não
/// tem módulo de negócio real: é por ele que a composição das condições e os dois modos são exercidos. O vínculo com o
/// tenant vem do resolver de teste do <c>Module.TenancyProbe</c>, que está na mesma saída de teste; o acesso à tela, do
/// <see cref="ProbeScreenGrants"/> daqui.
/// </summary>
public sealed class AuthorizationProbeModule : IModule
{
    internal static readonly ModuleTelemetry Telemetry = new(AuthorizationProbeDbContext.SchemaName);

    /// <summary>Tela usada pelos slices de prova. Só existe nas concessões em memória deste módulo.</summary>
    public const string ProbeScreenCode = "authorization-probe.records";

    public string Name => AuthorizationProbeDbContext.SchemaName;

    public ModuleKind Kind => ModuleKind.Business;

    public string RoutePrefix => "authorization-probe";
    public string Description => "Módulo de teste de negócio, para provar a autorização por tela com Leitura ou Escrita.";

    public void ConfigureServices(IHostApplicationBuilder builder)
    {
        builder.AddModuleDbContext<AuthorizationProbeDbContext>(AuthorizationProbeDbContext.SchemaName);
        builder.Services.AddSingleton<ScreenProbeExecutions>();
        builder.Services.AddSingleton<ProbeScreenGrants>();
        builder.Services.AddScoped<IScreenAccessResolver, ProbeScreenAccessResolver>();
        builder.Services.AddUseCasesFromAssembly(typeof(AuthorizationProbeModule).Assembly, Telemetry);
        builder.Services.AddModuleValidators(typeof(AuthorizationProbeModule).Assembly);
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) =>
        endpoints.MapModuleGroup(RoutePrefix, Name)
            .MapEndpointsFromAssembly(typeof(AuthorizationProbeModule).Assembly);
}

/// <summary>
/// Quantas vezes cada caso de uso de prova rodou. É o que prova que a recusa aconteceu antes do caso de uso, e não
/// dentro dele: numa requisição negada, a contagem não muda.
/// </summary>
public sealed class ScreenProbeExecutions
{
    private int _count;

    public int Count => Volatile.Read(ref _count);

    public void Record() => Interlocked.Increment(ref _count);
}
