using System.Collections.Concurrent;
using Shared.Contracts.Tenancy;

namespace Module.TenancyProbe.Shared;

/// <summary>
/// Vínculos de teste entre conta e tenant, em memória. O Devkit Produto ainda não tem módulo dono do vínculo; o módulo de teste
/// faz esse papel para que a resolução do tenant e a reconferência sob a trava sejam provadas de ponta a ponta. Cada
/// vínculo tem um membro próprio, como um módulo de negócio teria (ADR-016, item 2).
/// </summary>
public sealed class ProbeMemberships
{
    private readonly ConcurrentDictionary<(Guid UserId, Guid TenantId), Guid> members = new();

    /// <summary>Cria o vínculo ativo e devolve o membro que a conta passa a ter no tenant.</summary>
    public Guid Grant(Guid userId, Guid tenantId) => members.GetOrAdd((userId, tenantId), _ => Guid.CreateVersion7());

    /// <summary>Encerra o vínculo: a requisição seguinte, e o comando que ainda espera a trava, são recusados.</summary>
    public void Revoke(Guid userId, Guid tenantId) => members.TryRemove((userId, tenantId), out _);

    public Guid? Find(Guid userId, Guid tenantId) => members.TryGetValue((userId, tenantId), out var member) ? member : null;
}

/// <summary>Implementação de teste do contrato de vínculo, sobre <see cref="ProbeMemberships"/>.</summary>
internal sealed class ProbeMembershipResolver(ProbeMemberships memberships) : ITenantMembershipResolver
{
    public Task<Guid?> ResolveMemberAsync(Guid userId, Guid tenantId, CancellationToken ct) =>
        Task.FromResult(memberships.Find(userId, tenantId));
}
