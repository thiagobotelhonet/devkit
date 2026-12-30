using System.Collections.Concurrent;
using Serilog.Core;
using Serilog.Events;

namespace Tests.Integration.Infra;

/// <summary>
/// Guarda os eventos de log de um host, já sanitizados pelo <c>PrivacyLogSink</c>, para os testes conferirem o que foi
/// registrado. Registre como <c>ILogEventSink</c> nos serviços do host: o Serilog da API lê os sinks do container.
/// </summary>
internal sealed class CaptureSink(ConcurrentQueue<LogEvent> events) : ILogEventSink
{
    public void Emit(LogEvent logEvent) => events.Enqueue(logEvent);
}
