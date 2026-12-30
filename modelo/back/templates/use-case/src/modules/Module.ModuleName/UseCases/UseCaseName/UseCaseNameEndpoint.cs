using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Http.Validation;
#if (business)
using Shared.WebHost.Tenancy;
#endif

namespace Module.ModuleName.UseCases.UseCaseName;

/// <summary>
/// Só adapta HTTP (NET-37): rota e verbo, validação, documentação em pt-BR, os status e a conversão do <c>Result</c>.
#if (business)
/// O tenant vem do cabeçalho, conferido contra o vínculo antes do validator (<c>RequireTenant</c>, EXT-06).
#else
/// Endpoint administrativo usa <c>RequireAuthorization(Policies.Administration)</c> com <c>WithActionName</c> (EXT-07).
#endif
/// </summary>
internal sealed class UseCaseNameEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
#if (write)
        group.MapPost("/use-case-route", async (UseCaseNameRequest request,
                IUseCase<UseCaseNameRequest, UseCaseNameResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToHttpResult())
            .WithName("UseCaseName")
            .WithSummary("Descreva a operação em uma frase")
            .WithDescription("""
                Descreva em pt-BR os campos, as regras, os erros (`ModuleName.Reason`), os eventos publicados e quem pode executar.
                """)
#else
        group.MapGet("/use-case-route/{id:guid}", async ([AsParameters] UseCaseNameRequest request,
                IUseCase<UseCaseNameRequest, UseCaseNameResponse> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToHttpResult())
            .WithName("UseCaseName")
            .WithSummary("Descreva a consulta em uma frase")
            .WithDescription("""
                Descreva em pt-BR o que a consulta devolve, os erros (`ModuleName.Reason`) e quem pode consultar.
                """)
#endif
            .WithValidation<UseCaseNameRequest>()
#if (business)
            .RequireTenant()
#endif
            .RequireAuthorization()
#if (write)
            .Produces<UseCaseNameResponse>();
#else
            .Produces<UseCaseNameResponse>()
            .ProducesProblem(StatusCodes.Status404NotFound);
#endif
}
