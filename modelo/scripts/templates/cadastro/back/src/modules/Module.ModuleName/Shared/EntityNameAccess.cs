using Shared.Contracts.Common;
using Shared.Contracts.Identity;

namespace Module.ModuleName.Shared;

/// <summary>Quem usa o cadastro de {{plural}}. As policies dos casos de uso perguntam aqui: a regra muda num lugar só (SAP-16).</summary>
internal static class EntityNameAccess
{
    public static bool CanUseEntityPlural(this ICurrentUser user) =>
        user.IsAuthenticated && user.Id is not null && user.HasRole(DefaultRoles.Administrator);
}
