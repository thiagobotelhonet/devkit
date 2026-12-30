namespace Shared.Contracts.Common;

/// <summary>Usuário autenticado na requisição corrente. Fonte para auditoria (CreatedBy/UpdatedBy/DeletedBy).</summary>
public interface ICurrentUser
{
    Guid? Id { get; }
    string? Name { get; }
    string? Email { get; }

    /// <summary>
    /// O provedor de identidade confirmou o <see cref="Email"/> (claim <c>email_verified</c>). Falso sem a claim, para que
    /// uma regra que dependa do e-mail recuse em vez de confiar num endereço não confirmado.
    /// </summary>
    bool EmailVerified { get; }
    bool IsAuthenticated { get; }
    IReadOnlyCollection<string> Roles { get; }
    bool HasRole(string role);
}
