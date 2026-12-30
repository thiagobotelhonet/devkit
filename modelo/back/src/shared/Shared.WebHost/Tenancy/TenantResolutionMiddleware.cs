using System.Diagnostics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Serilog.Context;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Contracts.Tenancy;
using Shared.Http.Endpoints;
using Shared.Kernel.Tenancy;
using Shared.Observability;

namespace Shared.WebHost.Tenancy;

/// <summary>
/// Resolve o tenant da requisição depois da autenticação e da autorização, e antes do validator e do caso de uso
/// (ADR-016, itens 2 e 3). Endpoint com <c>RequireTenant()</c>: cabeçalho ausente ou fora do formato dá 400
/// <c>Tenancy.TenantNotSelected</c>; sem vínculo ativo, 403 <c>Authorization.ResourceDenied</c>, sem dizer se o tenant
/// existe. Endpoint de administração que identifica o tenant pela rota: cabeçalho com outro tenant dá 400
/// <c>Tenancy.TenantMismatch</c>. Nos demais, o cabeçalho é ignorado. A conferência acontece a cada requisição, sem cache.
/// </summary>
internal sealed class TenantResolutionMiddleware(RequestDelegate next, IOptions<TenancyOptions> options, ICurrentUser user)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var endpoint = context.GetEndpoint();
        if (endpoint is null)
        {
            await next(context);
            return;
        }

        var settings = options.Value;
        if (endpoint.Metadata.GetMetadata<TenantRequiredMetadata>() is not null)
        {
            if (!TryReadTenant(context.Request.Headers, settings.HeaderName, out var tenantId))
            {
                await WriteProblemAsync(context, StatusCodes.Status400BadRequest, TenancyErrorCodes.TenantNotSelected,
                    "Requisição inválida", detail: null);
                return;
            }

            var resolver = context.RequestServices.GetRequiredService<ITenantMembershipResolver>();
            // A resolução devolve o membro, não um booleano: a autorização por tela precisa dele e esta é a única
            // consulta da requisição que já o tem. Sem vínculo ativo, não há membro e nega-se aqui.
            Guid? memberId = user.Id is { } userId
                ? await resolver.ResolveMemberAsync(userId, tenantId, context.RequestAborted)
                : null;
            if (memberId is null)
            {
                await WriteProblemAsync(context, StatusCodes.Status403Forbidden, AuthorizationErrors.ResourceDenied.Code, "Acesso negado",
                    AuthorizationErrors.ResourceDenied.Message);
                return;
            }

            context.Items[ObservabilityExtensions.TenantIdItem] = tenantId;
            Activity.Current?.SetTag("tenant.id", tenantId.ToString("D"));
            using (TenantContext.Use(tenantId, TenantOrigin.Request, memberId))
            using (LogContext.PushProperty("TenantId", tenantId))
            {
                await next(context);
            }
            return;
        }

        if (context.Request.Headers.ContainsKey(settings.HeaderName) && IsAdministration(endpoint)
            && context.Request.RouteValues.TryGetValue(settings.RouteParameterName, out var routeValue)
            && Guid.TryParse(routeValue?.ToString(), out var routeTenant)
            && (!TryReadTenant(context.Request.Headers, settings.HeaderName, out var headerTenant) || headerTenant != routeTenant))
        {
            await WriteProblemAsync(context, StatusCodes.Status400BadRequest, TenancyErrorCodes.TenantMismatch,
                "Requisição inválida", detail: null);
            return;
        }

        await next(context);
    }

    /// <summary>Um único valor, Guid não vazio. Qualquer outra forma é tenant não selecionado.</summary>
    private static bool TryReadTenant(IHeaderDictionary headers, string name, out Guid tenantId)
    {
        tenantId = Guid.Empty;
        return headers.TryGetValue(name, out var values) && values.Count == 1
            && Guid.TryParse(values[0], out tenantId) && tenantId != Guid.Empty;
    }

    /// <summary>
    /// Endpoint de administração: exige a policy de administração. Rotas autenticadas sem essa policy também podem ter
    /// o tenant na rota (um convite para outro tenant, por exemplo) e ignoram o cabeçalho (ADR-016, item 3).
    /// </summary>
    private static bool IsAdministration(Endpoint endpoint) =>
        endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Any(a => a.Policy == Policies.Administration);

    /// <summary>
    /// Os dois 400 de tenant só acontecem por defeito do cliente e não têm texto para a pessoa: vão sem detail, e o front
    /// mostra o texto genérico. O código diz a causa.
    /// </summary>
    private static Task WriteProblemAsync(HttpContext context, int status, string code, string title, string? detail) =>
        Results.Problem(statusCode: status, title: title, detail: detail, type: "urn:problem:" + code,
            extensions: new Dictionary<string, object?> { ["code"] = code }).ExecuteAsync(context);
}
