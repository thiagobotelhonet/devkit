namespace Shared.Contracts.Identity;

/// <summary>Códigos de erro da autenticação, devolvidos no ProblemDetails.</summary>
public static class IdentityErrorCodes
{
    /// <summary>
    /// Token válido de conta sem conta local ativa: inexistente, excluída ou desativada (401). Diferente do 401 sem
    /// código de token ausente, inválido, vencido ou revogado, para o cliente mostrar "conta sem acesso" em vez de
    /// mandar a pessoa ao login de novo.
    /// </summary>
    public const string LocalAccountNotActive = "Identity.LocalAccountNotActive";
}
