using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Module.RateLimitProbe;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Security;

/// <summary>
/// Quais rotas atendem sem login (A01). A lista é fechada: rota nova sem login entra aqui de propósito, com o motivo no
/// plano e outra proteção no lugar. A que não declara nada fica fechada.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class AnonymousRoutesTests(ApiFactory factory)
{
    /// <summary>A documentação só existe em desenvolvimento, e o aviso do fornecedor de e-mail se protege pela assinatura.</summary>
    private static readonly string[] Expected =
    [
        "/",
        "/health/live",
        "/health/ready",
        "/openapi/{documentName}.json",
        "/openapi/{documentName}.yaml",
        "/scalar",
        WebhookApiFactory.Route,
    ];

    [Fact]
    public void Only_the_listed_routes_answer_without_sign_in()
    {
        using var webhook = factory.WithWebHostBuilder(builder => builder
            .UseSetting("Outbox:Enabled", "false")
            .UseSetting("Email:Webhook:Enabled", "true")
            .UseSetting("Email:Webhook:SigningSecret", WebhookApiFactory.Secret));
        _ = webhook.CreateClient();

        var anonymous = webhook.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<IAllowAnonymous>() is not null)
            .Select(e => "/" + (e.RoutePattern.RawText ?? "").Trim('/'))
            // O Scalar publica a página e os arquivos dela, todos sob /scalar.
            .Select(route => route.StartsWith("/scalar/", StringComparison.Ordinal) ? "/scalar" : route)
            .Distinct()
            .Order(StringComparer.Ordinal);

        anonymous.ShouldBe(Expected.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task A_route_that_declares_nothing_requires_sign_in()
    {
        using var anonymous = factory.CreateClient();
        using var signedIn = factory.CreateClient();
        signedIn.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate());

        (await anonymous.GetAsync(RateLimitProbeModule.UndeclaredRoute)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await signedIn.GetAsync(RateLimitProbeModule.UndeclaredRoute)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await anonymous.GetAsync("/api/v1/does-not-exist")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}
