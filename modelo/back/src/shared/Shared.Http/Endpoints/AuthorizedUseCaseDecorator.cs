using Microsoft.Extensions.DependencyInjection;
using Shared.Kernel.Results;
namespace Shared.Http.Endpoints;
/// <summary>
/// Recusa de acesso a recurso, a mesma em toda barreira (policy do caso de uso, resolução do tenant e reconferência sob a
/// trava), para a resposta não revelar qual delas negou.
/// </summary>
public static class AuthorizationErrors
{
    public static readonly Error ResourceDenied = Error.Forbidden("Authorization.ResourceDenied", "Acesso ao recurso não autorizado.");
}
internal sealed class AuthorizedUseCaseDecorator<TRequest, TResponse>(IUseCase<TRequest, TResponse> inner, IAccessPolicy<TRequest> policy)
    : IUseCase<TRequest, TResponse>
{
    public async Task<Result<TResponse>> HandleAsync(TRequest request, CancellationToken ct)
    {
        if (request is null || !await policy.CanExecuteAsync(request, ct))
            return AuthorizationErrors.ResourceDenied;
        return await inner.HandleAsync(request, ct);
    }
}
internal static class AuthorizedExecution
{
    public static object Create(IServiceProvider provider, Type useCaseType, Type contractType)
    {
        var requestType = contractType.GenericTypeArguments[0];
        var policy = provider.GetRequiredService(typeof(IAccessPolicy<>).MakeGenericType(requestType));
        return ActivatorUtilities.CreateInstance(provider, typeof(AuthorizedUseCaseDecorator<,>).MakeGenericType(contractType.GenericTypeArguments),
            provider.GetRequiredService(useCaseType), policy);
    }
}
