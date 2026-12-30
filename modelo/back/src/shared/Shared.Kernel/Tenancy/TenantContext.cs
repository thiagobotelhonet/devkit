namespace Shared.Kernel.Tenancy;

/// <summary>De onde veio o tenant da operação corrente.</summary>
public enum TenantOrigin
{
    /// <summary>Resolvido na requisição HTTP, a partir do cabeçalho e do vínculo ativo de quem chamou.</summary>
    Request,

    /// <summary>Definido pela própria aplicação: entrega de evento da Outbox ou rotina que percorre tenants.</summary>
    System,
}

/// <summary>Tenant da operação corrente. Sem tenant, nenhum dado de tenant é lido nem gravado (ADR-016).</summary>
public interface ICurrentTenant
{
    /// <summary>Identificador do tenant, ou <c>null</c> fora de um contexto de tenant.</summary>
    Guid? Id { get; }

    /// <summary>Origem do tenant, ou <c>null</c> fora de um contexto de tenant.</summary>
    TenantOrigin? Origin { get; }

    /// <summary>
    /// Membro que a conta tem no tenant corrente, resolvido junto do vínculo pelo módulo dono dele. O valor é opaco
    /// para a infraestrutura: quem o interpreta é o módulo que concede acesso. É <c>null</c> fora de um contexto de
    /// tenant e em <see cref="TenantOrigin.System"/>, onde não há pessoa: entrega de evento e rotina da própria
    /// aplicação não autorizam por tela.
    /// </summary>
    Guid? MemberId { get; }
}

/// <summary>
/// Acessor ambiente do tenant, no mesmo padrão de <c>IHttpContextAccessor</c>: o valor segue o fluxo assíncrono, então
/// chega aos escopos de DI que a fronteira de comando e a entrega de eventos criam (ADR-016, item 8). Quem define é a
/// resolução HTTP e o processador da Outbox; filtro, interceptores, chave de consistência e telemetria só leem.
/// </summary>
public sealed class TenantContext : ICurrentTenant
{
    private static readonly AsyncLocal<Scope?> Current = new();

    public Guid? Id => Current.Value?.TenantId;

    public TenantOrigin? Origin => Current.Value?.Origin;

    public Guid? MemberId => Current.Value?.MemberId;

    /// <summary>Define o tenant até o <c>Dispose</c>, que restaura o anterior.</summary>
    /// <param name="tenantId">Tenant da operação.</param>
    /// <param name="origin">De onde o tenant veio.</param>
    /// <param name="memberId">
    /// Membro que a conta tem nesse tenant, resolvido junto do vínculo. Fica nulo em
    /// <see cref="TenantOrigin.System"/>, onde não há pessoa, e quando o chamador não precisa dele.
    /// </param>
    /// <exception cref="ArgumentException"><paramref name="tenantId"/> vazio.</exception>
    public static IDisposable Use(Guid tenantId, TenantOrigin origin, Guid? memberId = null)
    {
        if (tenantId == Guid.Empty)
            throw new ArgumentException("O tenant não pode ser vazio.", nameof(tenantId));

        var scope = new Scope(tenantId, origin, memberId, Current.Value);
        Current.Value = scope;
        return scope;
    }

    private sealed class Scope(Guid tenantId, TenantOrigin origin, Guid? memberId, Scope? previous) : IDisposable
    {
        private bool _disposed;

        public Guid TenantId { get; } = tenantId;

        public TenantOrigin Origin { get; } = origin;

        public Guid? MemberId { get; } = memberId;

        public void Dispose()
        {
            if (_disposed) return;
            _disposed = true;
            if (ReferenceEquals(Current.Value, this))
                Current.Value = previous;
        }
    }
}
