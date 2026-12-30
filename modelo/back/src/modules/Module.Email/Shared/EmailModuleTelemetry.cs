using System.Diagnostics.Metrics;
using Shared.Observability.Telemetry;

namespace Module.Email.Shared;

/// <summary>
/// Contadores do registro de envios, no mesmo medidor do envio (<c>{Prefix}.Email</c>, ADR-018), só com rótulos de
/// conjunto fechado: categoria e status. Nada que identifique a mensagem ou a pessoa.
/// </summary>
internal static class EmailModuleTelemetry
{
    public static readonly string Name = ModuleTelemetry.Prefix + ".Email";
    public static readonly Meter Meter = new(Name);

    /// <summary>Mudanças de status do envio, por categoria e status novo; base dos alertas de devolução e reclamação.</summary>
    public static readonly Counter<long> StatusChanged = Meter.CreateCounter<long>(
        "email.delivery_status", description: "Mudanças de status dos envios de e-mail");

    /// <summary>Registros apagados pela retenção.</summary>
    public static readonly Counter<long> Pruned = Meter.CreateCounter<long>(
        "email.deliveries_pruned", description: "Registros de envio apagados pela retenção");
}
