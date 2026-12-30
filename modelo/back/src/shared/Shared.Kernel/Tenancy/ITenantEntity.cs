namespace Shared.Kernel.Tenancy;

/// <summary>
/// Entidade de dado de tenant. O <see cref="TenantId"/> é preenchido pelo interceptor a partir do contexto e não muda
/// depois de gravado; o caso de uso nunca o atribui. A configuração EF declara a entidade com <c>IsTenantData()</c>.
/// </summary>
public interface ITenantEntity
{
    Guid TenantId { get; }
}
