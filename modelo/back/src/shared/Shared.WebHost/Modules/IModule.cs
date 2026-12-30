using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Hosting;

namespace Shared.WebHost.Modules;

/// <summary>
/// Natureza do módulo. Decide se as funcionalidades dele declaram a tela do catálogo a que pertencem: a autorização
/// por tela só se aplica a módulo de negócio (ADR-021). Sem valor padrão de propósito, para que um módulo novo escolha
/// em vez de herdar a escolha de outro.
/// </summary>
public enum ModuleKind
{
    /// <summary>
    /// Plataforma: identidade, auditoria e o que mais atende a equipe que administra o produto, não o tenant cliente.
    /// Não declara tela e é protegido pelas policies de plataforma.
    /// </summary>
    Platform,

    /// <summary>
    /// Negócio: atende o tenant cliente por telas do catálogo. Toda funcionalidade declara a tela a que pertence, e a
    /// composição falha no startup quando a declaração falta.
    /// </summary>
    Business,
}

/// <summary>
/// Contrato de um módulo do monolito. O host descobre as implementações (assemblies <c>Module.*.dll</c>),
/// chama <see cref="ConfigureServices"/> na composição e <see cref="MapEndpoints"/> no pipeline.
/// Um módulo só conhece Shared.* e Shared.Contracts; nunca outro módulo diretamente.
/// </summary>
public interface IModule
{
    /// <summary>Nome do módulo, igual ao schema no banco e à tag no OpenAPI (ex.: "Identity").</summary>
    string Name { get; }

    /// <summary>Natureza do módulo, que decide se as funcionalidades dele declaram tela do catálogo.</summary>
    ModuleKind Kind { get; }

    /// <summary>Segmento de rota após <c>api/v1/</c> (ex.: "identity").</summary>
    string RoutePrefix { get; }

    /// <summary>Descrição em markdown exibida no Scalar para a tag do módulo.</summary>
    string Description { get; }

    void ConfigureServices(IHostApplicationBuilder builder);

    void MapEndpoints(IEndpointRouteBuilder endpoints);
}
