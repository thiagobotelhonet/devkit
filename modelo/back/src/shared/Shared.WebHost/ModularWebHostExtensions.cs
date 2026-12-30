using Microsoft.AspNetCore.Hosting;
using System.Globalization;
using System.Net;
using System.Threading.RateLimiting;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using Scalar.AspNetCore;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Data;
using Shared.Http.Results;
using Shared.Kernel.Tenancy;
using Shared.Messaging;
using Shared.Messaging.Email;
using Shared.Observability;
using Shared.WebHost.Middleware;
using Shared.WebHost.Modules;
using Shared.WebHost.OpenApi;
using Shared.WebHost.Security;
using Shared.WebHost.Operations;
using Shared.WebHost.Tenancy;

namespace Shared.WebHost;

/// <summary>
/// Composição do host: tudo o que é transversal (observabilidade, segurança, dados, mensageria, OpenAPI) fica aqui,
/// e o <c>Program.cs</c> do host tem 5 linhas. Um futuro Host.Worker reutiliza as mesmas peças.
/// </summary>
public static class ModularWebHostExtensions
{
    /// <summary>
    /// Compõe o host. O nome do serviço na telemetria vem de <c>OTEL_SERVICE_NAME</c>, a variável padrão do
    /// OpenTelemetry, que o ambiente define com o nome do produto (DB-API-22); sem ela, vale
    /// <paramref name="defaultServiceName"/>, que é neutro e diz só o papel do host.
    /// </summary>
    public static IHostApplicationBuilder AddModularWebHost(this WebApplicationBuilder builder, string defaultServiceName)
    {
        var serviceName = builder.Configuration["OTEL_SERVICE_NAME"] is { Length: > 0 } configured ? configured : defaultServiceName;
        // Mensagens humanas em pt-BR, sem alterar serialização, datas ou números dos contratos.
        ValidatorOptions.Global.LanguageManager.Culture = CultureInfo.GetCultureInfo("pt-BR");
        builder.WebHost.ConfigureKestrel(o =>
        {
            o.AddServerHeader = false;
            o.Limits.MaxRequestBodySize = 1_048_576;
            o.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(15);
        });
        var modules = ModuleDiscovery.Discover();
        builder.Services.AddSingleton<IReadOnlyList<IModule>>(modules);

        builder.AddObservability(serviceName);
        builder.AddSharedData();
        builder.AddSharedMessaging();
        // Envio de e-mail (ADR-018) só na API em execução: os comandos de operação (migrate, bootstrap-identity) não
        // enviam e-mail e não precisam da configuração Email, validada no startup.
        if (string.IsNullOrEmpty(builder.Configuration["Host:Command"])) builder.AddSharedEmail();

        builder.Services.AddHttpContextAccessor();
        builder.Services.AddSingleton<ICurrentUser, CurrentUser>();
        builder.Services.AddSingleton<ICurrentTenant, TenantContext>();
        builder.Services.AddHostedService<DatabaseRoleCheckHostedService>();
        builder.Services.AddOptions<TenancyOptions>().BindConfiguration(TenancyOptions.SectionName)
            .Validate(o => IsHeaderToken(o.HeaderName), "Tenancy:HeaderName precisa ser um nome de cabeçalho HTTP válido.")
            .Validate(o => !string.IsNullOrWhiteSpace(o.RouteParameterName), "Tenancy:RouteParameterName não configurado.")
            .ValidateOnStart();
        builder.Services.AddProblemDetails(o => o.CustomizeProblemDetails = ctx =>
        {
            // Status gerados pelo framework também seguem o idioma das mensagens da API e ganham um código estável quando a
            // causa é conhecida: corpo ou parâmetro ilegível (400), corpo grande demais (413) e tipo de conteúdo errado (415).
            // O código vem do status porque só o framework produz ProblemDetails sem código: os erros da API trazem o
            // próprio (ResultHttpExtensions, ValidationFilter, GlobalExceptionHandler). Quem criar outra resposta 400 sem
            // código passa a receber InvalidRequest; dê o código no produtor.
            if (!ctx.ProblemDetails.Extensions.ContainsKey("code"))
            {
                var (code, title) = ctx.ProblemDetails.Status switch
                {
                    400 => ("InvalidRequest", "Requisição inválida"),
                    401 => (null, "Não autenticado"),
                    403 => (null, "Acesso negado"),
                    404 => (null, "Recurso não encontrado"),
                    405 => (null, "Método não permitido"),
                    406 => (null, "Formato de resposta não aceito"),
                    413 => ("RequestTooLarge", "Corpo da requisição muito grande"),
                    415 => ("UnsupportedMediaType", "Tipo de conteúdo não suportado"),
                    429 => (null, "Muitas requisições"),
                    500 => (null, "Erro interno"),
                    503 => (null, "Serviço indisponível"),
                    _ => ((string?)null, ctx.ProblemDetails.Title),
                };
                ctx.ProblemDetails.Title = title;
                // O único status do framework com texto para a pessoa: o 413 vem de um envio grande, que ela pode
                // reduzir. Os demais ficam sem detail.
                if (code == "RequestTooLarge")
                    ctx.ProblemDetails.Detail ??= "O arquivo ou o conteúdo enviado é maior que o permitido.";
                if (code is not null)
                {
                    // type no mesmo formato dos erros da API.
                    ctx.ProblemDetails.Extensions["code"] = code;
                    ctx.ProblemDetails.Type = ResultHttpExtensions.ProblemTypeBase + code;
                }
            }
            ctx.ProblemDetails.Extensions.TryAdd("traceId", System.Diagnostics.Activity.Current?.TraceId.ToString() ?? ctx.HttpContext.TraceIdentifier);
            ctx.ProblemDetails.Instance ??= ctx.HttpContext.Request.Path;
        });
        builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
        // Corpo ou parâmetro ilegível responde 400 sem exceção em todos os ambientes (o padrão do ASP.NET Core lança só em
        // Development, e o GlobalExceptionHandler respondia 500): o código InvalidRequest vem do CustomizeProblemDetails
        // acima, e o log de requisições registra o 400 como requisição comum, sem stack trace nem nível de erro.
        builder.Services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = false);

        // Campo vazio vai como null, e não some: o contrato publicado diz que ele vem sempre, e o painel confere a resposta.
        builder.Services.ConfigureHttpJsonOptions(o =>
        {
            o.SerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter());
        });

        builder.Services.AddOpenApi("v1", o =>
        {
            o.AddDocumentTransformer((doc, ctx, ct) => new DocumentTransformer(ctx.ApplicationServices.GetRequiredService<IReadOnlyList<IModule>>(),
                OpenApiSettings.Title(ctx.ApplicationServices.GetRequiredService<IConfiguration>())).TransformAsync(doc, ctx, ct));
            o.AddOperationTransformer<SecurityOperationTransformer>();
            o.AddOperationTransformer<TenantHeaderOperationTransformer>();
        });

        AddSecurity(builder);
        AddRateLimiting(builder);
        AddCors(builder);
        AddHealthChecks(builder);

        builder.Services.Configure<ForwardedHeadersOptions>(o =>
        {
            o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            o.ForwardLimit = 1;
            // Os padrões de loopback permanecem; apenas proxies explicitamente configurados são adicionados.
            foreach (var proxy in builder.Configuration.GetSection("ReverseProxy:KnownProxies").Get<string[]>() ?? [])
                o.KnownProxies.Add(IPAddress.Parse(proxy));
        });

        foreach (var module in modules)
        {
            module.ConfigureServices(builder);
        }

        // Depois da composição de todos: a varredura de cada módulo já registrou as telas declaradas, e aqui se exige
        // o que o Kind do módulo implica (ADR-021).
        ScreenDeclarationRules.VerifyAll(modules, builder.Services);

        return builder;
    }

    public static WebApplication UseModularWebHost(this WebApplication app)
    {
        var modules = app.Services.GetRequiredService<IReadOnlyList<IModule>>();

        // Antes de montar o pipeline, e portanto antes de o Kestrel abrir a porta: o que um módulo exige para atender
        // qualquer requisição é conferido aqui, não num IHostedService, que já roda com o servidor aceitando conexão.
        // A conferência do resolver de telas fica aqui, e não na composição, porque o container já está montado,
        // inclusive com o que os testes registram por cima.
        ScreenDeclarationRules.EnsureAccessResolver(app.Services);
        app.Services.RunStartupChecks();

        app.UseForwardedHeaders();
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        app.UseMiddleware<SecurityHeadersMiddleware>();
        app.UseObservability();

        if (!app.Environment.IsDevelopment())
        {
            app.UseHsts();
        }

        app.UseCors();
        app.UseMiddleware<IngressRateLimitMiddleware>();
        app.UseAuthentication();
        app.UseRateLimiter();
        app.UseAuthorization();
        // Depois da autenticação e da autorização, antes do validator e do caso de uso (ADR-016, item 2).
        app.UseMiddleware<TenantResolutionMiddleware>();

        if (app.Environment.IsDevelopment() && app.Configuration.GetValue<bool>("OpenApi:Enabled"))
        {
            app.MapOpenApi("/openapi/{documentName}.json").AllowAnonymous();
            app.MapOpenApi("/openapi/{documentName}.yaml").AllowAnonymous();
            // Persistência de autenticação desligada de forma explícita: o substituto EnablePersistentAuthentication()
            // só sabe ligar, e ScalarDocumentationTests exige "persistAuth":false no HTML publicado.
#pragma warning disable CS0618 // Rever quando o Scalar remover WithPersistentAuthentication.
            app.MapScalarApiReference(o => o
                .WithTitle(OpenApiSettings.Title(app.Configuration))
                .WithOpenApiRoutePattern("/openapi/{documentName}.json")
                .AddDocument("v1", $"{OpenApiSettings.Title(app.Configuration)} v1")
                .AddPreferredSecuritySchemes("Bearer")
                .WithDefaultHttpClient(ScalarTarget.CSharp, ScalarClient.HttpClient)
                .WithPersistentAuthentication(false)
                .DisableTelemetry()
                .DisableDefaultFonts()
                .DisableAgent())
                .AllowAnonymous();
#pragma warning restore CS0618
            app.MapGet("/", () => Results.Redirect("/scalar")).ExcludeFromDescription().AllowAnonymous();
        }

        // Sondas de orquestrador não podem ser recusadas por limite: um 429 tiraria a réplica de circulação.
        app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous().DisableRateLimiting();
        app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = r => r.Tags.Contains("ready") }).AllowAnonymous().DisableRateLimiting();
        app.MapOperations();

        foreach (var module in modules)
        {
            module.MapEndpoints(app);
        }

        TenancyComposition.EnsureMembershipResolver(app);

        return app;
    }

    /// <summary>Nome de cabeçalho HTTP (token da RFC 9110): letras, dígitos e os símbolos permitidos.</summary>
    private static bool IsHeaderToken(string? name) =>
        !string.IsNullOrEmpty(name) && name.All(c => char.IsAsciiLetterOrDigit(c) || "!#$%&'*+-.^_`|~".Contains(c));

    private static void AddSecurity(WebApplicationBuilder builder)
    {
        builder.AddOidcAuthentication();

        builder.Services.AddAuthorizationBuilder()
            .AddPolicy(Policies.Administration, p => p.RequireRole(DefaultRoles.Administrator))
            // Vale para a rota que não declarou nem RequireAuthorization nem AllowAnonymous: esquecer fecha, não abre.
            // Endereço sem rota passa, para continuar respondendo 404.
            .SetFallbackPolicy(new AuthorizationPolicyBuilder()
                .RequireAssertion(x => x.User.Identity?.IsAuthenticated == true || (x.Resource as HttpContext)?.GetEndpoint() is null)
                .Build());
        // A recusa da policy de administração é registrada por quem implementa IAccessDenialRecorder, sem mudar a resposta.
        builder.Services.AddSingleton<IAuthorizationMiddlewareResultHandler, AccessDenialAuthorizationResultHandler>();
    }

    private static void AddRateLimiting(WebApplicationBuilder builder)
    {
        // PermitLimit é o padrão comum dos dois limites; AuthenticatedPermitLimit e AnonymousPermitLimit o sobrescrevem.
        var section = builder.Configuration.GetSection(RateLimits.Section);
        var fallback = RateLimits.ReadPermitLimit(section, "PermitLimit", 300, "RateLimiting:PermitLimit");
        var authenticated = RateLimits.ReadPermitLimit(section, "AuthenticatedPermitLimit", fallback, "RateLimiting:AuthenticatedPermitLimit");
        var anonymous = RateLimits.ReadPermitLimit(section, "AnonymousPermitLimit", fallback, "RateLimiting:AnonymousPermitLimit");
        var window = RateLimits.ReadWindowSeconds(section, "WindowSeconds", 60, "RateLimiting:WindowSeconds");
        builder.Services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
            {
                var key = RateLimits.PartitionKey(ctx);
                var limit = key.StartsWith("user:", StringComparison.Ordinal) ? authenticated : anonymous;
                return RateLimitPartition.GetFixedWindowLimiter(key, _ => RateLimits.FixedWindow(limit, window));
            });
            // Vale para o limite global e para as políticas nomeadas dos módulos. Sem IP nem id de usuário no log.
            o.OnRejected = async (ctx, ct) =>
            {
                RateLimits.WriteRetryAfter(ctx.HttpContext.Response, ctx.Lease);
                ctx.HttpContext.Response.ContentType = "application/problem+json";
                await ctx.HttpContext.Response.WriteAsJsonAsync(new Microsoft.AspNetCore.Mvc.ProblemDetails
                {
                    Status = StatusCodes.Status429TooManyRequests,
                    Title = "Muitas requisições",
                    Detail = "Limite de requisições excedido. Tente novamente em instantes.",
                    Type = Shared.Http.Results.ResultHttpExtensions.ProblemTypeBase + "RateLimitExceeded",
                }, ct);
            };
        });
    }

    private static void AddCors(WebApplicationBuilder builder)
    {
        var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        if (origins.Any(x => !Uri.TryCreate(x, UriKind.Absolute, out var uri) || x.Contains('*') ||
            uri.GetLeftPart(UriPartial.Authority) != x ||
            (uri.Scheme != "https" && !(builder.Environment.IsDevelopment() && uri.Scheme == "http"))))
            throw new InvalidOperationException("Cors:AllowedOrigins deve conter origens explícitas.");
        builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
            .WithOrigins(origins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .WithExposedHeaders("X-Correlation-Id", "Location")));
    }

    private static void AddHealthChecks(WebApplicationBuilder builder)
    {
        var cs = builder.Configuration.GetConnectionString(DataServiceCollectionExtensions.ConnectionStringName) ?? string.Empty;
        builder.Services.AddHealthChecks()
            .AddNpgSql(cs, name: "postgres", tags: ["ready"], failureStatus: HealthStatus.Unhealthy);
    }

    /// <summary>Atalho para módulos: registra validators FluentValidation do assembly.</summary>
    public static IServiceCollection AddModuleValidators(this IServiceCollection services, System.Reflection.Assembly assembly)
    {
        services.AddValidatorsFromAssembly(assembly, includeInternalTypes: true);
        return services;
    }
}
