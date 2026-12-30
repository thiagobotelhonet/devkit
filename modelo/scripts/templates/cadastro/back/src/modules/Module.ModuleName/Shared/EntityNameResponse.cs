using System.Linq.Expressions;
using Module.ModuleName.Domain;

namespace Module.ModuleName.Shared;

/// <summary>{{Singular}} como a API devolve: na lista, no detalhe e depois de gravar.</summary>
/// <param name="Version">Versão lida. Vai de volta ao editar, para uma pessoa não gravar por cima da outra.</param>
public sealed record EntityNameResponse(Guid Id, string Name, bool IsActive, DateTimeOffset CreatedAt, DateTimeOffset? UpdatedAt, uint Version)
{
    /// <summary>A projeção que a consulta faz no banco (NET-40).</summary>
    internal static readonly Expression<Func<EntityName, EntityNameResponse>> Projection =
        x => new EntityNameResponse(x.Id, x.Name, x.IsActive, x.CreatedAt, x.UpdatedAt, x.Version);

    private static readonly Func<EntityName, EntityNameResponse> Map = Projection.Compile();

    /// <summary>A mesma projeção, para o que acabou de ser gravado.</summary>
    internal static EntityNameResponse From(EntityName entity) => Map(entity);
}
