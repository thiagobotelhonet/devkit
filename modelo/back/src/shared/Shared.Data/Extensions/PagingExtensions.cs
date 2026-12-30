using Microsoft.EntityFrameworkCore;
using Shared.Contracts.Common;

namespace Shared.Data.Extensions;

public static class PagingExtensions
{
    /// <summary>
    /// Pagina uma consulta já projetada (somente as colunas necessárias) e ordenada. Página além do fim volta vazia, com o
    /// total, sem consultar os itens.
    /// </summary>
    public static async Task<PagedResult<T>> ToPagedResultAsync<T>(this IQueryable<T> query, PagedRequest paging, CancellationToken cancellationToken)
    {
        var page = paging.NormalizedPage;
        var size = paging.NormalizedSize;
        var total = await query.LongCountAsync(cancellationToken);
        // Em long: (page - 1) * size estoura int com página muito grande. O OFFSET negativo virava 500 no PostgreSQL, e o
        // estouro que dava a volta até um valor válido devolvia outra página.
        var skip = (long)(page - 1) * size;
        if (skip >= total || skip > int.MaxValue) return new PagedResult<T>([], page, size, total);
        var items = await query.Skip((int)skip).Take(size).ToListAsync(cancellationToken);
        return new PagedResult<T>(items, page, size, total);
    }
}
