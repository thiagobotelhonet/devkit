using Microsoft.AspNetCore.Builder;

namespace Shared.Http.Endpoints;

/// <summary>
/// O nome em português da ação que o endpoint executa, como a pessoa a lê fora da documentação técnica: "Listar
/// Usuários", e não <c>GET /users</c>. Quem registra a recusa de acesso usa o nome no lugar do endereço e do método.
/// </summary>
/// <param name="Name">Verbo no infinitivo e o objeto como a tela o chama.</param>
public sealed record ActionNameMetadata(string Name);

public static class ActionNameMetadataExtensions
{
    /// <summary>Declara o nome em português da ação do endpoint (<see cref="ActionNameMetadata"/>).</summary>
    public static RouteHandlerBuilder WithActionName(this RouteHandlerBuilder builder, string name)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        return builder.WithMetadata(new ActionNameMetadata(name));
    }
}
