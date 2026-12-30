using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Data.Outbox;
using Shared.Http.Endpoints;
using Shared.Messaging;
namespace Shared.WebHost.Operations;
public static class OperationsEndpoints
{
    /// <summary>Tag OpenAPI das rotas de operação; a descrição dela é escrita pelo <c>DocumentTransformer</c>.</summary>
    public const string Tag = "Operations";

    public static void MapOperations(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/v1/operations").RequireAuthorization(Policies.Administration).WithTags(Tag);
        group.MapGet("/outbox", (OutboxRuntimeState state) => state.Read())
            .WithName("OutboxStatus")
            .WithActionName("Consultar a fila de eventos")
            .WithDescription("""
                Mostra, por módulo, o estado da fila de eventos de integração: mensagens pendentes, mensagens em dead letter e a idade da pendente mais antiga.

                Use para confirmar que a entrega está andando antes de investigar uma mensagem específica.

                **Perfil exigido:** `Administrator`.
                """);
        group.MapGet("/outbox/{module}/dead-letters", async (string module, IEnumerable<IOutboxStore> stores, CancellationToken ct) =>
        {
            var store = stores.SingleOrDefault(s => s.Module == module);
            return store is null ? Results.NotFound() : Results.Ok(await store.ListDeadLettersAsync(ct));
        }).WithName("OutboxDeadLetters")
            .WithActionName("Consultar eventos com falha")
            .WithDescription("""
                Lista as mensagens do módulo que esgotaram as tentativas de entrega, com o erro classificado. A resposta não traz o conteúdo da mensagem.

                `404` quando o módulo não tem fila de Outbox.

                **Perfil exigido:** `Administrator`.
                """);
        group.MapPost("/outbox/{module}/{id:guid}/replay", async (string module, Guid id, ReplayRequest request,
            IEnumerable<IOutboxStore> stores, ICurrentUser user, CancellationToken ct) =>
        {
            if (request.ReasonCode is null || request.ReasonCode.Length is < 3 or > 80 ||
                request.ReasonCode.Any(c => !(char.IsAsciiLetterOrDigit(c) || c is '-' or '_' or '.')))
                return Results.BadRequest(new { code = "InvalidReasonCode" });
            var store = stores.SingleOrDefault(s => s.Module == module);
            if (store is null) return Results.NotFound();
            return await store.ReplayAsync(id, user.Id!.Value, request.ReasonCode, ct) ? Results.NoContent() : Results.Conflict();
        }).WithName("OutboxReplay")
            .WithActionName("Reprocessar evento com falha")
            .WithDescription("""
                Reabre a mensagem em dead letter para nova entrega. Isso não garante que o efeito já aconteceu: a entrega acontece depois, pelo processador da Outbox.

                - `reasonCode` é obrigatório, com 3 a 80 caracteres (letras, dígitos, `-`, `_` ou `.`), sem dado pessoal. Fica registrado junto com quem pediu o reprocessamento.
                - `204`: a mensagem foi reaberta.
                - `400 InvalidReasonCode`: o `reasonCode` está fora da regra acima.
                - `404`: o módulo não tem fila de Outbox.
                - `409`: a mensagem não está elegível para reprocessamento.

                **Perfil exigido:** `Administrator`.
                """);
        app.MapGet("/health/processing", (OutboxRuntimeState state, IEnumerable<IOutboxStore> stores) =>
        {
            var snapshots = state.Read();
            var healthy = snapshots.Count == stores.Count() && snapshots.All(s => (DateTimeOffset.UtcNow - s.ObservedAt).TotalSeconds < 30 && s.DeadLetters == 0);
            return Results.Json(new { status = healthy ? "Healthy" : "Degraded" }, statusCode: healthy ? 200 : 503);
        }).WithName("ProcessingHealth").WithActionName("Consultar a saúde do processamento")
            .RequireAuthorization(Policies.Administration).ExcludeFromDescription();
    }
    public sealed record ReplayRequest(string ReasonCode);
}
