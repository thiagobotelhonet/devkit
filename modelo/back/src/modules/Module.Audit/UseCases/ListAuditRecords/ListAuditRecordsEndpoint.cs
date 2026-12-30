using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Http.Validation;

namespace Module.Audit.UseCases.ListAuditRecords;

internal sealed class ListAuditRecordsEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("/records", async ([AsParameters] ListAuditRecordsRequest request, IUseCase<ListAuditRecordsRequest, PagedResult<ListAuditRecordsItemResponse>> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToHttpResult())
            .WithName("ListAuditRecords")
            .WithSummary("Lista registros de auditoria (paginado)")
            .WithDescription("""
                Consulta a trilha de auditoria, do mais recente para o mais antigo (`occurredOn` desc). Filtros opcionais, combinados com AND:

                | Parâmetro | Descrição |
                |-----------|-----------|
                | `module` | Módulo de origem (ex.: `Identity`) |
                | `entityName` | Nome da entidade (ex.: `User`) |
                | `entityId` | Chave primária da entidade no formato `Propriedade=valor` (ex.: `Id=<guid>`) |
                | `userId` | Guid do usuário que fez a alteração |
                | `operation` | `Insert`, `Update` ou `Delete` |
                | `actionCode` | Código de uma ação de negócio declarada (ex.: `identity.user-registered`); código desconhecido é recusado |
                | `actionCategory` | Categoria de ação (`Users`, `Security`); vale como o conjunto dos códigos dela |
                | `affectedScopeId` | Recorte afetado pela ação, como o módulo dono o declarou |
                | `occurredFrom`, `occurredUntil` | Intervalo (ISO-8601, inclusivo) do momento da alteração |
                | `page`, `pageSize` | Paginação (máx. 100 por página) |
                | `sortBy`, `direction` | Campo permitido e direção `Asc`/`Desc` |

                Cada item traz a ação de negócio (`actionCode`), com `actionName`, `actionCategory` e `actionCategoryName` resolvidos na leitura, e o `actionDetail` gravado; todos nulos quando a escrita não declarou ação.
                A listagem não traz os dados antes/depois; use `GET /api/v1/audit/records/{id}` para o detalhe.
                **Perfil exigido:** `Administrator`.
                """)
            .WithValidation<ListAuditRecordsRequest>()
            .WithActionName("Listar registros de auditoria")
            .RequireAuthorization(Policies.Administration)
            .Produces<PagedResult<ListAuditRecordsItemResponse>>();
}
