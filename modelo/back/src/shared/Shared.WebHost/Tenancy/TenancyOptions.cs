namespace Shared.WebHost.Tenancy;

/// <summary>
/// Nomes que o host escolhe para identificar o tenant na requisição (ADR-016, itens 2 e 3). O host define os dois em
/// <c>Tenancy</c> (no modelo, <c>X-Tenant-Id</c> e <c>tenantId</c>); o mecanismo não conhece o nome de negócio do tenant.
/// </summary>
public sealed class TenancyOptions
{
    public const string SectionName = "Tenancy";

    /// <summary>Cabeçalho com o identificador interno (Guid) do tenant selecionado.</summary>
    public string HeaderName { get; set; } = "";

    /// <summary>Parâmetro de rota com que os endpoints de administração identificam o tenant.</summary>
    public string RouteParameterName { get; set; } = "";
}

/// <summary>Metadado do endpoint de dado de tenant, posto por <see cref="TenancyEndpointExtensions.RequireTenant"/>.</summary>
public sealed class TenantRequiredMetadata
{
    public static readonly TenantRequiredMetadata Instance = new();

    private TenantRequiredMetadata()
    {
    }
}
