using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Module.ModuleName.Domain;
using Module.ModuleName.Shared;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;
using Shared.Data.Extensions;
using Shared.Http.Endpoints;
using Shared.Http.Results;
using Shared.Http.Validation;
using Shared.Kernel.Results;
using Shared.Kernel.Text;

namespace Module.ModuleName.UseCases.ListEntityPlural;

/// <param name="Search">Parte do nome, com ou sem acento, em maiúscula ou minúscula.</param>
/// <param name="IsActive">Situação; sem ela, vêm todos.</param>
/// <param name="SortBy"><c>name</c> (padrão) ou <c>createdAt</c>.</param>
public sealed record ListEntityPluralRequest(string? Search = null, bool? IsActive = null, string? SortBy = null,
    SortDirection Direction = SortDirection.Asc, int Page = 1, int PageSize = 20);

internal sealed class ListEntityPluralValidator : AbstractValidator<ListEntityPluralRequest>
{
    internal static readonly string[] SortFields = ["name", "createdAt"];

    public ListEntityPluralValidator()
    {
        RuleFor(x => x.Search).MaximumCharacters(EntityName.NameMaxLength).WithMessage(ValidationMessages.MaximumLength)
            .Must(search => search is null || TextCleaning.IsStorable(search)).WithMessage(ValidationMessages.InvalidCharacters);
        RuleFor(x => x.SortBy).Must(field => field is null || SortFields.Contains(field)).WithMessage("Escolha uma ordenação da lista.");
    }
}

internal sealed class ListEntityPluralUseCase(ModuleNameDbContext db)
    : IUseCase<ListEntityPluralRequest, PagedResult<EntityNameResponse>>
{
    public async Task<Result<PagedResult<EntityNameResponse>>> HandleAsync(ListEntityPluralRequest request, CancellationToken ct)
    {
        var query = db.EntityPlural.TagWith("ModuleName.ListEntityPlural").AsNoTracking();
        var search = TextCleaning.NormalizeForSearch(request.Search);
        if (search.Length > 0) query = query.Where(x => x.SearchName.Contains(search));
        if (request.IsActive is { } isActive) query = query.Where(x => x.IsActive == isActive);

        return await Sort(query, request.SortBy, request.Direction == SortDirection.Desc)
            .Select(EntityNameResponse.Projection)
            .ToPagedResultAsync(new PagedRequest(request.Page, request.PageSize), ct);
    }

    // O Id desempata: sem ele, um registro poderia aparecer em duas páginas.
    private static IQueryable<EntityName> Sort(IQueryable<EntityName> query, string? field, bool descending) => (field, descending) switch
    {
        ("createdAt", false) => query.OrderBy(x => x.CreatedAt).ThenBy(x => x.Id),
        ("createdAt", true) => query.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id),
        (_, true) => query.OrderByDescending(x => x.SearchName).ThenByDescending(x => x.Id),
        _ => query.OrderBy(x => x.SearchName).ThenBy(x => x.Id),
    };
}

internal sealed class ListEntityPluralAccessPolicy(ICurrentUser user) : IAccessPolicy<ListEntityPluralRequest>
{
    public Task<bool> CanExecuteAsync(ListEntityPluralRequest request, CancellationToken ct) => Task.FromResult(user.CanUseEntityPlural());
}

internal sealed class ListEntityPluralEndpoint : IEndpoint
{
    public static void Map(IEndpointRouteBuilder group) =>
        group.MapGet("{{rota}}", async ([AsParameters] ListEntityPluralRequest request,
                IUseCase<ListEntityPluralRequest, PagedResult<EntityNameResponse>> useCase, CancellationToken ct) =>
                (await useCase.HandleAsync(request, ct)).ToHttpResult())
            .WithName("ListEntityPlural")
            .WithSummary("Lista {{plural}} (paginado)")
            .WithDescription("""
                Lista {{plural}} em ordem de nome. `search` acha por parte do nome, sem diferenciar acento nem maiúscula; `isActive` filtra a situação; `sortBy` aceita `name` e `createdAt`, com `direction` `Asc` ou `Desc`. No máximo 100 por página.

                **Perfil exigido:** `Administrator`.
                """)
            .WithActionName("Listar {{plural}}")
            .WithValidation<ListEntityPluralRequest>()
            .RequireAuthorization(Policies.Administration)
            .Produces<PagedResult<EntityNameResponse>>();
}
