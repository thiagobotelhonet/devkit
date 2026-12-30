using System.Diagnostics;
using System.Diagnostics.Metrics;

namespace Shared.Observability.Telemetry;

/// <summary>
/// Fonte de traces e métricas por módulo. Convenção de nomes <c>Modular.{Module}</c>, capturados por curinga na
/// configuração do OpenTelemetry. O prefixo é neutro, sem o nome do produto (DB-API-22): quem identifica o produto na
/// telemetria é o nome do serviço, que vem da configuração (<c>OTEL_SERVICE_NAME</c>). Cada módulo mantém uma instância (ex.: <c>IdentityTelemetry.Instance</c>) e a entrega a
/// <c>AddUseCasesFromAssembly</c>, que abre a atividade e registra as métricas de cada caso de uso.
/// </summary>
public sealed class ModuleTelemetry
{
    public const string Prefix = "Modular";

    public ModuleTelemetry(string module)
    {
        Module = module;
        ActivitySource = new ActivitySource($"{Prefix}.{module}");
        Meter = new Meter($"{Prefix}.{module}");
        ExecutedUseCases = Meter.CreateCounter<long>("usecase.executions", description: "Casos de uso executados");
        FailedUseCases = Meter.CreateCounter<long>("usecase.failures", description: "Casos de uso com falha de negócio");
        UseCaseDuration = Meter.CreateHistogram<double>("usecase.duration", unit: "ms", description: "Duração dos casos de uso");
    }

    public string Module { get; }
    public ActivitySource ActivitySource { get; }
    public Meter Meter { get; }
    public Counter<long> ExecutedUseCases { get; }
    public Counter<long> FailedUseCases { get; }
    public Histogram<double> UseCaseDuration { get; }

    public Activity? StartActivity(string useCase) => ActivitySource.StartActivity($"{Module}.{useCase}", ActivityKind.Internal);

    public void RecordExecution(string useCase, bool success, double durationMs, string? errorCode = null)
    {
        var tags = new TagList { { "usecase", useCase }, { "module", Module } };
        ExecutedUseCases.Add(1, tags);
        UseCaseDuration.Record(durationMs, tags);
        if (!success)
        {
            tags.Add("error.code", errorCode);
            FailedUseCases.Add(1, tags);
        }
    }
}
