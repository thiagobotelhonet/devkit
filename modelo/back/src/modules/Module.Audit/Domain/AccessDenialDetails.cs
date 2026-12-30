namespace Module.Audit.Domain;

/// <summary>
/// Textos do registro de acesso negado que não são código de ação. Ficam fora de
/// <see cref="AccessDenialAuditActions"/> porque toda constante de texto daquela classe é lida como código de ação pelo
/// teste do catálogo.
/// </summary>
public static class AccessDenialDetails
{
    /// <summary>O detalhe quando a ação tentada não declarou nome em português.</summary>
    public const string UnnamedAction = "Ação administrativa";
}
