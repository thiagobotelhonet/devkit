using Shared.Http.Endpoints;

namespace Module.ModuleName.UseCases.UseCaseName;

#if (business)
/// <summary>
/// Quem executa: o membro do tenant da requisição com a tela concedida no modo que o caso de uso exige (Escrita com
/// <c>[Command]</c>, Leitura sem ele). Toda a decisão vem da tela declarada no caso de uso; a policy não repete o código
/// nem o modo (DB-API-21, EXT-05). Sem concessão, nega (EXT-03).
/// </summary>
/// <remarks>
/// Com dono do recurso a conferir, componha no servidor (SAP-14): <c>await screens.CanUseAsync(ct) &amp;&amp; &lt;conferência&gt;</c>.
/// Regra repetida entre policies vira serviço pequeno em <c>Module.ModuleName/Shared/</c> (SAP-16).
/// </remarks>
internal sealed class UseCaseNameAccessPolicy(ScreenAccessRule<UseCaseNameRequest> screens)
    : IAccessPolicy<UseCaseNameRequest>
{
    public Task<bool> CanExecuteAsync(UseCaseNameRequest request, CancellationToken ct) => screens.CanUseAsync(ct);
}
#else
/// <summary>
/// Quem pode executar o caso de uso. Nasce negando tudo (falha fechada): escreva a regra antes de liberar o endpoint.
/// </summary>
/// <remarks>
/// Padrão da base, com <c>ICurrentUser user</c> injetado:
/// <code>
/// if (!user.IsAuthenticated || user.Id is null) return false;
/// if (user.HasRole(DefaultRoles.Administrator)) return true;
/// // regra de dono/contexto do recurso, consultada no servidor
/// </code>
/// Regra repetida entre policies vira serviço pequeno em <c>Module.ModuleName/Shared/</c>.
/// </remarks>
internal sealed class UseCaseNameAccessPolicy : IAccessPolicy<UseCaseNameRequest>
{
    public Task<bool> CanExecuteAsync(UseCaseNameRequest request, CancellationToken ct) => Task.FromResult(false);
}
#endif
