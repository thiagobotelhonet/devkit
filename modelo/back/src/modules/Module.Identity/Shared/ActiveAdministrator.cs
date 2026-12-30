using Microsoft.EntityFrameworkCore;
using Shared.Contracts.Common;
using Shared.Contracts.Identity;

namespace Module.Identity.Shared;

/// <summary>
/// Regra de acesso comum às escritas administrativas do Identity: quem executa tem o perfil
/// <see cref="DefaultRoles.Administrator"/> no token e conta local ativa no banco. A autenticação confere a conta só na
/// entrada da requisição; nas policies de <c>[Command]</c>, esta consulta roda na transação do comando, depois da trava
/// <c>"Identity"</c>. Assim, quem foi desativado por outro administrador entre a autenticação e a trava é recusado, e dois
/// administradores que se desativam ao mesmo tempo não ficam os dois inativos: sempre resta um administrador ativo.
/// </summary>
internal sealed class ActiveAdministrator(IdentityDbContext db, ICurrentUser user)
{
    /// <summary>
    /// Verdadeiro quando o ator tem o perfil administrativo e conta local ativa. A recusa por perfil é decidida antes de
    /// qualquer leitura: sem o perfil, o banco não é consultado.
    /// </summary>
    /// <param name="queryTag">Constante <c>TagWith</c> da policy que chama, para identificar a consulta.</param>
    /// <param name="ct">Cancelamento da requisição.</param>
    public async Task<bool> IsActorAsync(string queryTag, CancellationToken ct) =>
        user.IsAuthenticated && user.Id is { } actor && user.HasRole(DefaultRoles.Administrator)
        && await db.Users.TagWith(queryTag).AnyAsync(u => u.Id == actor && u.IsActive, ct);
}
