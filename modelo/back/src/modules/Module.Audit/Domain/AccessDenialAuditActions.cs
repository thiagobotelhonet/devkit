using Shared.Contracts.Audit;

namespace Module.Audit.Domain;

/// <summary>
/// A ação do acesso negado, que este módulo grava quando a API recusa uma chamada a endpoint da policy de
/// administração por falta do perfil exigido (ADR-020, "Acesso negado").
/// </summary>
/// <remarks>
/// O detalhe do registro é o nome da ação tentada, gravado em <c>ActionDetail</c> no momento da recusa. Ao contrário do
/// nome da ação de negócio, que é resolvido na leitura, corrigir o nome de um endpoint não corrige os registros já
/// gravados. O valor do código é contrato: renomear a constante é livre, mudar o valor tiraria do filtro o que já foi
/// gravado.
/// </remarks>
public static class AccessDenialAuditActions
{
    /// <summary>Acesso negado por falta do perfil exigido.</summary>
    public const string AccessDenied = "audit.access-denied";

    /// <summary>A ação com o nome que a pessoa lê e a categoria Segurança.</summary>
    public static IReadOnlyList<AuditActionDescriptor> All { get; } =
    [
        new(AccessDenied, "Acesso negado", nameof(AuditActionCategory.Security)),
    ];
}
