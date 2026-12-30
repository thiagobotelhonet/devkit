namespace Shared.Contracts.Identity;

/// <summary>Perfis (roles) conhecidos por toda a aplicação.</summary>
public static class DefaultRoles
{
    public const string Administrator = "Administrator";
    /// <summary>Perfil comum, sem permissões administrativas.</summary>
    public const string User = "User";

    public static readonly IReadOnlyList<string> All = [Administrator, User];
}

/// <summary>Políticas de autorização compartilhadas entre os módulos.</summary>
public static class Policies
{
    /// <summary>Exige o perfil <see cref="DefaultRoles.Administrator"/>.</summary>
    public const string Administration = "Administration";
}
