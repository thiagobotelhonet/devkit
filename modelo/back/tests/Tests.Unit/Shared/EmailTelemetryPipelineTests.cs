using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using OpenTelemetry;
using OpenTelemetry.Trace;
using Shared.Messaging.Email;
using Shared.Observability;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// O span do envio de e-mail entra na rota única de telemetria pelo curinga <c>Modular.*</c>, sem registro próprio,
/// e chega ao exportador só com a categoria (ADR-018).
/// </summary>
public sealed class EmailTelemetryPipelineTests
{
    private const string Category = "tests.email-pipeline";

    [Fact]
    public async Task Email_span_reaches_the_pipeline_with_only_the_category()
    {
        var exported = new ConcurrentQueue<Activity>();
        var builder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings { EnvironmentName = "Development" });
        builder.Configuration["OTEL_EXPORTER_OTLP_ENDPOINT"] = "";
        builder.Configuration["Observability:TraceSampleRatio"] = "1.0";
        builder.AddObservability("EmailPipelineTest");
        builder.Services.ConfigureOpenTelemetryTracerProvider(tracing => tracing.AddProcessor(new CaptureProcessor(exported)));
        using var host = builder.Build();
        await host.StartAsync();
        var sender = new SmtpEmailSender(Options.Create(new EmailOptions
        {
            From = "no-reply@example.test",
            Smtp = new EmailOptions.SmtpSettings { Host = "127.0.0.1", Port = FreePort(), Security = EmailSecurity.None },
        }), EmailTemplateFixture.CatalogWith(Category), new RecordingDeliveryLog());

        await Should.ThrowAsync<EmailDeliveryException>(() => sender.SendAsync(
            new EmailMessage("ana.pipeline@example.test", Category, "chave-pipeline", EmailTemplateFixture.Variables()), CancellationToken.None));
        host.Services.GetRequiredService<TracerProvider>().ForceFlush();
        await host.StopAsync();

        // Outros testes enviam em paralelo e geram o mesmo span: este é o da categoria própria do teste.
        var span = exported.Where(a => a.DisplayName == "email.send" && Equals(a.GetTagItem("category"), Category)).ShouldHaveSingleItem();
        span.Source.Name.ShouldBe("Modular.Email");
        span.Status.ShouldBe(ActivityStatusCode.Error);
        span.TagObjects.Select(tag => tag.Key).ShouldBe(["category"]);
        span.GetTagItem("category").ShouldBe(Category);
    }

    private static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    /// <summary>Exportador em memória: guarda o que sai do pipeline, depois dos processadores de privacidade.</summary>
    private sealed class CaptureProcessor(ConcurrentQueue<Activity> exported) : BaseProcessor<Activity>
    {
        public override void OnEnd(Activity data)
        {
            if (data.Source.Name.StartsWith("Modular.", StringComparison.Ordinal)) exported.Enqueue(data);
        }
    }
}
