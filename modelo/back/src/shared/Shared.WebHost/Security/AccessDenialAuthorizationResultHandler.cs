using System.Diagnostics;
using System.Diagnostics.Metrics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Contracts.Security;
using Shared.Http.Endpoints;
using Shared.Observability.Telemetry;

namespace Shared.WebHost.Security;

/// <summary>
/// Vê a recusa da policy de administração e pede o registro dela, sem mudar a resposta. A recusa
/// por falta do perfil de administração sai do middleware de autorização, antes dos endpoint filters e dos casos de
/// uso; é só aqui que ela é visível.
/// </summary>
/// <remarks>
/// <para>
/// Registra só quando, ao mesmo tempo, o resultado é <see cref="PolicyAuthorizationResult.Forbidden"/>, a conta está
/// autenticada e o endpoint exige a policy <see cref="Policies.Administration"/>. 401 sai antes, na autenticação; a
/// recusa de recurso da <c>IAccessPolicy</c> e a recusa de tenant saem depois, e nenhuma delas passa por aqui.
/// </para>
/// <para>
/// A falha do registro nunca muda a resposta: vai para o log, sem dado pessoal (só o código da ação e o tipo da
/// exceção), e para o contador <c>authorization.denial_record_failures</c>. Sem <see cref="IAccessDenialRecorder"/>
/// registrado, só repassa.
/// </para>
/// </remarks>
internal sealed class AccessDenialAuthorizationResultHandler(TimeProvider clock, ILogger<AccessDenialAuthorizationResultHandler> logger)
    : IAuthorizationMiddlewareResultHandler
{
    /// <summary>O código da ação tentada quando o endpoint não tem nome.</summary>
    internal const string UnnamedAction = "Unnamed";

    private static readonly Meter Meter = new($"{ModuleTelemetry.Prefix}.Authorization");
    private static readonly Counter<long> RecordFailures = Meter.CreateCounter<long>("authorization.denial_record_failures",
        description: "Recusas de acesso que não puderam ser registradas");
    private readonly AuthorizationMiddlewareResultHandler inner = new();

    public async Task HandleAsync(RequestDelegate next, HttpContext context, AuthorizationPolicy policy, PolicyAuthorizationResult authorizeResult)
    {
        if (authorizeResult.Forbidden && context.User.Identity?.IsAuthenticated == true) await TryRecordAsync(context);
        await inner.HandleAsync(next, context, policy, authorizeResult);
    }

    private async Task TryRecordAsync(HttpContext context)
    {
        var endpoint = context.GetEndpoint();
        if (endpoint is null || !endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Any(data => data.Policy == Policies.Administration))
            return;
        var recorder = context.RequestServices.GetService<IAccessDenialRecorder>();
        var userId = context.RequestServices.GetRequiredService<ICurrentUser>().Id;
        if (recorder is null || userId is null) return;
        var action = endpoint.Metadata.GetMetadata<IEndpointNameMetadata>()?.EndpointName is { Length: > 0 } name ? name : UnnamedAction;
        try
        {
            await recorder.RecordAsync(new AccessDenial(userId.Value, action, endpoint.Metadata.GetMetadata<ActionNameMetadata>()?.Name,
                Activity.Current?.TraceId.ToString(), clock.GetUtcNow()), CancellationToken.None);
        }
        catch (Exception exception)
        {
            RecordFailures.Add(1);
            logger.LogWarning("Não foi possível registrar o acesso negado à ação {AttemptedAction}: {ErrorType}",
                action, exception.GetType().Name);
        }
    }
}
