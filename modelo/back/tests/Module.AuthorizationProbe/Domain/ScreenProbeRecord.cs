using Shared.Kernel.Entities;
using Shared.Kernel.Results;
using Shared.Kernel.Tenancy;

namespace Module.AuthorizationProbe.Domain;

/// <summary>
/// Registro de teste da autorização por tela (ADR-021). Existe para que a prova tenha o que gravar e o que consultar, e
/// para provar que a requisição negada não grava nada. O <see cref="TenantId"/> nunca vem do request.
/// </summary>
public sealed class ScreenProbeRecord : BaseEntity, ITenantEntity
{
    public const int NameMaxLength = 100;

    private ScreenProbeRecord()
    {
    }

    public Guid TenantId { get; private set; }

    public string Name { get; private set; } = string.Empty;

    public static ScreenProbeRecord Create(string name) => new() { Name = name };
}

public static class AuthorizationProbeErrors
{
    public static readonly Error NameTaken =
        Error.Conflict("AuthorizationProbe.NameTaken", "Já existe um registro com esse nome.");
}
