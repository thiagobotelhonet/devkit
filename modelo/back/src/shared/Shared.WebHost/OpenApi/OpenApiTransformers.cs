using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Microsoft.OpenApi;
using Shared.WebHost.Modules;
using Shared.WebHost.Operations;
using Shared.WebHost.Tenancy;

namespace Shared.WebHost.OpenApi;

/// <summary>
/// O título do documento e do Scalar. Vem de <c>OpenApi:Title</c>, que o ambiente define com o nome do produto: o código
/// da API não leva marca (DB-API-22). Sem a chave, o título é neutro.
/// </summary>
internal static class OpenApiSettings
{
    public const string DefaultTitle = "API";

    public static string Title(IConfiguration configuration) =>
        configuration["OpenApi:Title"] is { Length: > 0 } title ? title : DefaultTitle;
}

/// <summary>Informações gerais (markdown), esquema Bearer e descrição de cada módulo como tag.</summary>
internal sealed class DocumentTransformer(IReadOnlyList<IModule> modules, string title) : IOpenApiDocumentTransformer
{
    /// <summary>Descrição da tag Operations: o que é a Outbox e para que servem as rotas de operação.</summary>
    private const string OperationsDescription = """
        Operações da Outbox. A Outbox guarda os eventos de integração na mesma transação da alteração que os gerou e os entrega aos módulos que os consomem depois do commit. As rotas abaixo mostram o estado dessa fila e permitem reprocessar o que falhou, sem acesso direto ao banco.

        `GET /outbox` mostra, por módulo, quantas mensagens estão pendentes, quantas estão em dead letter e há quanto tempo a pendente mais antiga espera.

        `GET /outbox/{module}/dead-letters` lista as mensagens que esgotaram as tentativas de entrega, com o erro classificado. A resposta não traz o conteúdo da mensagem.

        `POST /outbox/{module}/{id}/replay` reabre uma dead letter para nova entrega. Exige um `reasonCode`, registrado junto com quem pediu o reprocessamento. A resposta `204` indica que a mensagem foi reaberta, não que o efeito já aconteceu. A resposta `409` indica que a mensagem não está elegível para reprocessamento.

        Use essas rotas quando um efeito entre módulos não aconteceu. Consulte as dead letters, corrija a causa e só então faça o replay.

        O acesso é restrito ao perfil `Administrator`.
        """;

    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        document.Info = new OpenApiInfo
        {
            Title = title,
            Version = "v1",
            Description = """
                ## Convenções
                - Prefixo `api/v1/{module}`; recursos no plural, sem verbos na URL.
                - Erros seguem **RFC 9457 (Problem Details)** com a extensão `code` (estável, ex.: `Identity.AlreadyLinked`).
                - Listagens são paginadas: `page` e `pageSize` (máx. 100) e retornam `items`, `total`, `totalPages`.
                - Todo response carrega `X-Correlation-Id` (aceita o enviado pelo cliente) para correlação com logs e traces.
                - Autenticação **Bearer JWT**: obtenha um access token no provedor OIDC usando Authorization Code + PKCE.

                ## Módulos
                Cada módulo possui seu schema no banco, seus casos de uso e seu grupo de endpoints (uma tag por módulo).
                """,
        };

        document.Components ??= new OpenApiComponents();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Informe apenas o token (o prefixo `Bearer` é adicionado automaticamente).",
        };

        document.Tags ??= new HashSet<OpenApiTag>();
        foreach (var module in modules)
        {
            SetTagDescription(document, module.Name, module.Description);
        }
        SetTagDescription(document, OperationsEndpoints.Tag, OperationsDescription);

        return Task.CompletedTask;
    }

    /// <summary>
    /// Preenche a descrição da tag. Os endpoints criam a tag ao usar <c>WithTags</c>, e um <c>Add</c> com o mesmo nome é
    /// ignorado pelo conjunto, então a descrição precisa ser escrita na tag que já existe.
    /// </summary>
    private static void SetTagDescription(OpenApiDocument document, string name, string description)
    {
        var tag = document.Tags!.FirstOrDefault(t => t.Name == name);
        if (tag is null)
        {
            tag = new OpenApiTag { Name = name };
            document.Tags!.Add(tag);
        }
        tag.Description = description;
    }
}

/// <summary>Adiciona o requisito Bearer nas operações protegidas (as anônimas ficam sem cadeado).</summary>
internal sealed class SecurityOperationTransformer : IOpenApiOperationTransformer
{
    public Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        var metadata = context.Description.ActionDescriptor.EndpointMetadata;
        var anonymous = metadata.OfType<IAllowAnonymous>().Any();
        var protectedEndpoint = metadata.OfType<IAuthorizeData>().Any();
        if (protectedEndpoint && !anonymous)
        {
            operation.Security ??= [];
            operation.Security.Add(new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference("Bearer", context.Document)] = [],
            });
        }

        return Task.CompletedTask;
    }
}

/// <summary>Declara o cabeçalho do tenant como obrigatório nas operações com <c>RequireTenant()</c>.</summary>
internal sealed class TenantHeaderOperationTransformer(IOptions<TenancyOptions> options) : IOpenApiOperationTransformer
{
    public Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        if (context.Description.ActionDescriptor.EndpointMetadata.OfType<TenantRequiredMetadata>().Any())
        {
            operation.Parameters ??= [];
            operation.Parameters.Add(new OpenApiParameter
            {
                Name = options.Value.HeaderName,
                In = ParameterLocation.Header,
                Required = true,
                Description = "Identificador interno do tenant selecionado. Ausente ou fora do formato: 400 `Tenancy.TenantNotSelected`; sem vínculo ativo: 403 `Authorization.ResourceDenied`.",
                Schema = new OpenApiSchema { Type = JsonSchemaType.String, Format = "uuid" },
            });
        }

        return Task.CompletedTask;
    }
}
