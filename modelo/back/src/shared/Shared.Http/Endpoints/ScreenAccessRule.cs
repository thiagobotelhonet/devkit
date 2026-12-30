using Shared.Contracts.Authorization;
using Shared.Kernel.Tenancy;

namespace Shared.Http.Endpoints;

/// <summary>
/// Compõe as condições da autorização por tela da funcionalidade que atende <typeparamref name="TRequest"/>:
/// módulo habilitado para o tenant, tela concedida ao membro e a ação cabendo no modo concedido. O vínculo ativo,
/// que é a primeira condição, chega resolvido no contexto do tenant (ADR-016) e não é consultado de novo aqui.
///
/// A tela e o modo exigido vêm da declaração do próprio caso de uso, achada pelo tipo do request: a policy do slice
/// não repete nenhum dos dois.
/// </summary>
/// <remarks>
/// Qualquer condição falsa devolve <c>false</c>, e nada no retorno diz qual: a recusa é a mesma para as quatro, para
/// a resposta não revelar quais tenants, módulos ou telas existem. Quem traduz o <c>false</c> em
/// 403 <c>Authorization.ResourceDenied</c> é o <see cref="AuthorizedUseCaseDecorator{TRequest,TResponse}"/>.
/// </remarks>
public sealed class ScreenAccessRule<TRequest>(
    IScreenAccessResolver resolver, IScreenDeclarations declarations, ICurrentTenant tenant)
{
    /// <exception cref="InvalidOperationException">
    /// A funcionalidade não declarou tela. É contrato violado, não recusa: a composição deveria ter falhado no
    /// startup, e recusar em silêncio aqui esconderia o defeito.
    /// </exception>
    public async Task<bool> CanUseAsync(CancellationToken ct)
    {
        var declaration = declarations.For(typeof(TRequest))
            ?? throw new InvalidOperationException(
                $"O request {typeof(TRequest).Name} não tem tela declarada. Marque o caso de uso com [Screen(\"<código>\")].");

        // Sem tenant, ou sem membro, não há o que consultar: entrega de evento e rotina não autorizam por tela.
        if (tenant.Id is not { } tenantId || tenant.MemberId is not { } memberId) return false;

        var granted = await resolver.ResolveAsync(tenantId, memberId, declaration.Code, ct);
        return granted is { } access && access >= declaration.Required;
    }
}
