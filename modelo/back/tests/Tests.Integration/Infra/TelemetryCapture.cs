using System.Collections.Concurrent;
using System.Diagnostics;
using System.Diagnostics.Metrics;

namespace Tests.Integration.Infra;

/// <summary>Escuta traces e métricas do processo enquanto um teste de privacidade roda.</summary>
internal sealed class TelemetryCapture : IDisposable
{
    private readonly ActivityListener activities;

    private TelemetryCapture()
    {
        activities = new ActivityListener
        {
            ShouldListenTo = _ => true,
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = a =>
            {
                Traces.Enqueue(a.DisplayName);
                foreach (var tag in a.TagObjects) Traces.Enqueue($"{tag.Key}={tag.Value}");
                foreach (var e in a.Events) Traces.Enqueue(e.Name + string.Join(',', e.Tags.Select(t => $"{t.Key}={t.Value}")));
            },
        };
        ActivitySource.AddActivityListener(activities);
        Meters = new MeterListener { InstrumentPublished = (instrument, l) => l.EnableMeasurementEvents(instrument) };
        Meters.SetMeasurementEventCallback<long>((_, _, tags, _) => Record(tags));
        Meters.SetMeasurementEventCallback<double>((_, _, tags, _) => Record(tags));
        Meters.SetMeasurementEventCallback<int>((_, _, tags, _) => Record(tags));
        Meters.Start();
    }

    public ConcurrentQueue<string> Traces { get; } = new();
    public ConcurrentQueue<string> Metrics { get; } = new();
    public MeterListener Meters { get; }

    public static TelemetryCapture Start() => new();

    private void Record(ReadOnlySpan<KeyValuePair<string, object?>> tags)
    {
        foreach (var tag in tags) Metrics.Enqueue($"{tag.Key}={tag.Value}");
    }

    public void Dispose()
    {
        Meters.Dispose();
        activities.Dispose();
    }
}
