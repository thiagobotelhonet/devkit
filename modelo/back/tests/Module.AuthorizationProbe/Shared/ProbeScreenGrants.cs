using System.Collections.Concurrent;
using Shared.Contracts.Authorization;

namespace Module.AuthorizationProbe.Shared;

/// <summary>
/// Concessões de tela em memória, no lugar do módulo dono do catálogo e das concessões, que o Devkit Produto ainda não tem
/// (ADR-021). Sem concessão, o resolver responde <c>null</c>, que é como um resolver real responde a módulo não
/// habilitado, tela não concedida e código inexistente: a infraestrutura não distingue os três.
/// </summary>
public sealed class ProbeScreenGrants
{
    private readonly ConcurrentDictionary<(Guid TenantId, Guid MemberId, string ScreenCode), ScreenAccess> grants = new();

    /// <summary>Concede a tela ao membro no tenant, substituindo o modo de uma concessão anterior.</summary>
    public void Grant(Guid tenantId, Guid memberId, ScreenAccess access,
        string screenCode = AuthorizationProbeModule.ProbeScreenCode) =>
        grants[(tenantId, memberId, screenCode)] = access;

    /// <summary>Retira a concessão: a requisição seguinte é recusada.</summary>
    public void Revoke(Guid tenantId, Guid memberId, string screenCode = AuthorizationProbeModule.ProbeScreenCode) =>
        grants.TryRemove((tenantId, memberId, screenCode), out _);

    public ScreenAccess? Find(Guid tenantId, Guid memberId, string screenCode) =>
        grants.TryGetValue((tenantId, memberId, screenCode), out var access) ? access : null;
}

/// <summary>Implementação de teste do contrato de acesso à tela, sobre <see cref="ProbeScreenGrants"/>.</summary>
internal sealed class ProbeScreenAccessResolver(ProbeScreenGrants grants) : IScreenAccessResolver
{
    public Task<ScreenAccess?> ResolveAsync(Guid tenantId, Guid memberId, string screenCode, CancellationToken ct) =>
        Task.FromResult(grants.Find(tenantId, memberId, screenCode));
}
