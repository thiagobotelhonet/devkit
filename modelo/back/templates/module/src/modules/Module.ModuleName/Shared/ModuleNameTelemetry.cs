using Shared.Observability.Telemetry;

namespace Module.ModuleName.Shared;

/// <summary>Telemetria do módulo, com o nome do schema: entra na rota única de telemetria (ARQ-31).</summary>
internal static class ModuleNameTelemetry
{
    public static readonly ModuleTelemetry Instance = new(ModuleNameDbContext.SchemaName);
}
