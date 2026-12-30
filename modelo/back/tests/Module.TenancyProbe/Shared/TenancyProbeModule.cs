using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Shared.Contracts.Tenancy;
using Shared.Contracts.TenancyProbe;
using Module.TenancyProbe.Shared.Handlers;
using Shared.Data;
using Shared.Messaging;
using Shared.Http.Endpoints;
using Shared.Observability.Telemetry;
using Shared.WebHost;
using Shared.WebHost.Modules;

namespace Module.TenancyProbe.Shared;

/// <summary>Módulo de teste com dado de tenant (ADR-016).</summary>
public sealed class TenancyProbeModule : IModule
{
    internal static readonly ModuleTelemetry Telemetry = new(TenancyProbeDbContext.SchemaName);

    public string Name => TenancyProbeDbContext.SchemaName;

    public ModuleKind Kind => ModuleKind.Platform;

    public string RoutePrefix => "tenancy-probe";
    public string Description => "Módulo de teste com dado de tenant, para provar o isolamento entre tenants.";

    public void ConfigureServices(IHostApplicationBuilder builder)
    {
        builder.AddModuleDbContext<TenancyProbeDbContext>(TenancyProbeDbContext.SchemaName);
        builder.Services.AddSingleton<ProbeExecutions>();
        builder.Services.AddSingleton<ProbeMemberships>();
        builder.Services.AddScoped<ITenantMembershipResolver, ProbeMembershipResolver>();
        builder.Services.AddIntegrationEventHandler<ProbeRecordCreated, ProbeRecordCreatedHandler>();
        builder.Services.AddUseCasesFromAssembly(typeof(TenancyProbeModule).Assembly, Telemetry);
        builder.Services.AddModuleValidators(typeof(TenancyProbeModule).Assembly);
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) =>
        endpoints.MapModuleGroup(RoutePrefix, Name).MapEndpointsFromAssembly(typeof(TenancyProbeModule).Assembly);
}

/// <summary>Quantas vezes cada caso de uso do módulo de teste rodou: prova que a recusa veio antes dele.</summary>
public sealed class ProbeExecutions
{
    private int _count;

    public int Count => Volatile.Read(ref _count);

    public void Record() => Interlocked.Increment(ref _count);
}
