using System.Collections.Concurrent;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Serilog;
using Serilog.Core;
using Serilog.Events;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Contracts;

/// <summary>
/// O log de requisição vai para o logger do próprio host, não para o <c>Log.Logger</c> estático, e nenhum host troca o
/// estático: com vários hosts no mesmo processo (como nos testes), cada um vê só os próprios eventos.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class RequestLoggingTests(ApiFactory factory)
{
    private const string Route = "/api/v1/identity/users/me";
    private static readonly TimeSpan Deadline = TimeSpan.FromSeconds(10);

    [Fact]
    public async Task Request_log_reaches_only_the_logger_of_the_host_that_served_it()
    {
        var staticLogger = Log.Logger;
        var servedLogs = new ConcurrentQueue<LogEvent>();
        var otherLogs = new ConcurrentQueue<LogEvent>();
        await using var served = Capturing(servedLogs);
        using var client = served.CreateClient();
        // Criado depois: sem logger por host, o estático ficava com este, e o log da requisição ao primeiro vinha para cá.
        await using var other = Capturing(otherLogs);
        using var otherClient = other.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate());

        using var response = await client.GetAsync(Route);

        response.EnsureSuccessStatusCode();
        (await EventuallyAsync(() => servedLogs.Any(IsRequestLog))).ShouldBeTrue("o host que atendeu não registrou a requisição");
        servedLogs.Single(IsRequestLog).Level.ShouldBe(LogEventLevel.Information);
        otherLogs.ShouldNotContain(e => e.RenderMessage().Contains("users/me", StringComparison.Ordinal));
        Log.Logger.ShouldBeSameAs(staticLogger);
    }

    private static bool IsRequestLog(LogEvent e) =>
        e.RenderMessage().Contains("HTTP \"GET\" \"api/v1/identity/users/me\" => 200", StringComparison.Ordinal);

    private WebApplicationFactory<Program> Capturing(ConcurrentQueue<LogEvent> logs) =>
        factory.WithWebHostBuilder(b => b
            .UseSetting("Serilog:MinimumLevel:Default", "Information")
            .UseSetting("Database:MigrateOnStartup", "false")
            .UseSetting("Outbox:Enabled", "false")
            .ConfigureServices(services => services.AddSingleton<ILogEventSink>(new CaptureSink(logs))));

    /// <summary>O middleware registra a requisição depois de a resposta chegar ao cliente; espera com prazo.</summary>
    private static async Task<bool> EventuallyAsync(Func<bool> condition)
    {
        var limit = DateTimeOffset.UtcNow + Deadline;
        while (!condition())
        {
            if (DateTimeOffset.UtcNow > limit) return false;
            await Task.Delay(25);
        }
        return true;
    }
}
