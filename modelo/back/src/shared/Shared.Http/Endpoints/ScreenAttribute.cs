using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Authorization;

namespace Shared.Http.Endpoints;

/// <summary>
/// Tela do catálogo a que a funcionalidade pertence. Obrigatório em módulo de negócio e recusado em módulo de
/// plataforma: a exigência é verificada na descoberta de módulos, que é quem conhece o tipo do módulo. O código é
/// conferido contra o catálogo pelo módulo dono dele, também no startup.
/// </summary>
/// <remarks>
/// O modo exigido não se declara aqui: ele é derivado do <see cref="CommandAttribute"/>, porque escrita de negócio já
/// é marcada como comando. Uma segunda declaração seria um par a manter em sincronia, e a divergência entre as duas
/// não falharia em compilação.
/// </remarks>
[AttributeUsage(AttributeTargets.Class, Inherited = false)]
public sealed class ScreenAttribute(string code) : Attribute
{
    /// <summary>Código estável da tela no catálogo, por exemplo <c>sales.orders.list</c>.</summary>
    public string Code { get; } = code;
}

/// <summary>Tela declarada por uma funcionalidade, com o modo que ela exige.</summary>
/// <param name="UseCase">Tipo do caso de uso, para nomear a funcionalidade nas mensagens de falha.</param>
/// <param name="Request">Tipo do request, que é a chave: é por ele que a policy do slice acha a declaração.</param>
/// <param name="Code">Código da tela no catálogo.</param>
/// <param name="Required">Modo exigido, derivado do <see cref="CommandAttribute"/>.</param>
public sealed record ScreenDeclaration(Type UseCase, Type Request, string Code, ScreenAccess Required);

/// <summary>
/// Telas declaradas pelas funcionalidades de um módulo, lidas na varredura. Três consumidores: a peça que compõe as
/// condições, a exigência por tipo de módulo na descoberta e a conferência contra o catálogo no módulo dono dele.
/// </summary>
public interface IScreenDeclarations
{
    /// <summary>Todas as declarações da varredura, para quem precisa percorrer.</summary>
    IReadOnlyCollection<ScreenDeclaration> All { get; }

    /// <summary>A declaração do caso de uso que atende este request, ou <c>null</c> quando ele não declarou tela.</summary>
    ScreenDeclaration? For(Type requestType);
}

internal sealed class ScreenDeclarations : IScreenDeclarations
{
    private readonly Dictionary<Type, ScreenDeclaration> _byRequest = [];

    /// <summary>
    /// O registro único da aplicação. A varredura roda uma vez por módulo, e todos escrevem no mesmo registro: a peça
    /// das condições resolve o contrato pelo container, que devolveria só o último registro se cada módulo tivesse o
    /// seu. Quem separa o que é de cada módulo é o assembly do caso de uso de cada declaração.
    /// </summary>
    internal static ScreenDeclarations Shared(IServiceCollection services)
    {
        if (services.FirstOrDefault(d => d.ServiceType == typeof(IScreenDeclarations))?.ImplementationInstance
            is ScreenDeclarations existing) return existing;

        var created = new ScreenDeclarations();
        services.AddSingleton<IScreenDeclarations>(created);
        return created;
    }

    public IReadOnlyCollection<ScreenDeclaration> All => _byRequest.Values;

    public ScreenDeclaration? For(Type requestType) =>
        _byRequest.TryGetValue(requestType, out var declaration) ? declaration : null;

    /// <exception cref="InvalidOperationException">
    /// Dois casos de uso declarando telas diferentes para o mesmo request: a policy não teria como escolher.
    /// </exception>
    internal void Add(ScreenDeclaration declaration)
    {
        if (_byRequest.TryGetValue(declaration.Request, out var existing))
        {
            if (existing == declaration) return;
            throw new InvalidOperationException(
                $"O request {declaration.Request.Name} tem duas declarações de tela diferentes: "
                + $"{existing.Code} em {existing.UseCase.Name} e {declaration.Code} em {declaration.UseCase.Name}.");
        }

        _byRequest.Add(declaration.Request, declaration);
    }
}
