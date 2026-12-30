namespace Shared.Contracts.Authorization;

/// <summary>
/// O que a pessoa pode fazer numa tela. Escrita contém Leitura, e a ausência de valor é "sem acesso": não existe
/// terceiro estado. Os números acompanham o modo do módulo dono das concessões, para que a conversão na fronteira
/// seja direta e uma divergência apareça em teste.
/// </summary>
public enum ScreenAccess
{
    /// <summary>Consultar.</summary>
    Read = 1,

    /// <summary>Consultar e gravar.</summary>
    Write = 2,
}

/// <summary>
/// Responde o acesso que um membro do tenant tem numa tela, já considerando a habilitação do módulo a que a tela
/// pertence. Implementado pelo módulo dono do catálogo e das concessões, no mesmo desenho do
/// <see cref="Tenancy.ITenantMembershipResolver"/>: o contrato é genérico e a implementação é única (ADR-021).
/// </summary>
public interface IScreenAccessResolver
{
    /// <param name="tenantId">Tenant da requisição, resolvido no servidor.</param>
    /// <param name="memberId">Membro que a conta tem nesse tenant, resolvido junto do vínculo.</param>
    /// <param name="screenCode">Código da tela declarado pela funcionalidade.</param>
    /// <param name="ct">Cancelamento da requisição.</param>
    /// <returns>
    /// O acesso concedido, ou <c>null</c> quando o módulo da tela não está habilitado para o tenant, quando a tela não
    /// foi concedida ao membro, ou quando o código não existe no catálogo. Os três casos respondem igual de propósito:
    /// quem chama não deve poder distinguir qual condição falhou.
    /// </returns>
    Task<ScreenAccess?> ResolveAsync(Guid tenantId, Guid memberId, string screenCode, CancellationToken ct);
}
