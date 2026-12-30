namespace Shared.Contracts.Tenancy;

/// <summary>
/// Responde se a conta tem vínculo ativo com o tenant. Implementado pelo módulo dono do vínculo; a resolução do tenant
/// na requisição e a reconferência sob a trava do comando dependem dele (ADR-016, item 2). Endpoint que exige tenant
/// sem nenhuma implementação registrada falha no startup.
/// </summary>
public interface ITenantMembershipResolver
{
    /// <summary>
    /// Resolve o vínculo ativo e, com ele, o membro que a conta tem no tenant. O identificador do membro é opaco para
    /// a infraestrutura: quem o interpreta é o módulo que concede acesso por tela. Devolver o membro aqui, em vez de
    /// um booleano, evita uma segunda consulta entre módulos no caminho de toda requisição.
    /// </summary>
    /// <param name="userId">Identificador da conta local autenticada.</param>
    /// <param name="tenantId">Tenant pedido pelo cliente; pode não existir, e então a resposta é <c>null</c>.</param>
    /// <param name="ct">Cancelamento da requisição.</param>
    /// <returns>O membro da conta nesse tenant, ou <c>null</c> sem vínculo ativo.</returns>
    Task<Guid?> ResolveMemberAsync(Guid userId, Guid tenantId, CancellationToken ct);
}

/// <summary>Códigos de erro da resolução do tenant, devolvidos no ProblemDetails.</summary>
public static class TenancyErrorCodes
{
    /// <summary>Endpoint de dado de tenant chamado sem o cabeçalho, ou com valor que não é Guid (400).</summary>
    public const string TenantNotSelected = "Tenancy.TenantNotSelected";

    /// <summary>Endpoint que identifica o tenant pela rota recebeu o cabeçalho com outro tenant (400).</summary>
    public const string TenantMismatch = "Tenancy.TenantMismatch";
}
