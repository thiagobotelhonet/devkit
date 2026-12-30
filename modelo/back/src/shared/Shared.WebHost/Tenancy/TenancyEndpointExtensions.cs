using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Shared.WebHost.Tenancy;

public static class TenancyEndpointExtensions
{
    /// <summary>
    /// Declara o endpoint como de dado de tenant: a requisição precisa trazer o cabeçalho configurado em
    /// <see cref="TenancyOptions.HeaderName"/>, conferido contra o vínculo ativo de quem chama antes do validator e do
    /// caso de uso. O OpenAPI passa a declarar o cabeçalho como obrigatório.
    /// </summary>
    public static TBuilder RequireTenant<TBuilder>(this TBuilder builder) where TBuilder : IEndpointConventionBuilder =>
        builder.WithMetadata(TenantRequiredMetadata.Instance)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden);
}
