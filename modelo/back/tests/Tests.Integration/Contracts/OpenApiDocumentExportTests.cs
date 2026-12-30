using System.Text.Json.Nodes;
using Module.AuthorizationProbe.Shared;
using Module.RateLimitProbe;
using Module.TenancyProbe.Shared;
using Shared.WebHost.Modules;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Contracts;

/// <summary>
/// Grava o documento OpenAPI em arquivo, para quem precisa do contrato sem subir o ambiente local (por exemplo, para gerar
/// tipos de um cliente). Só grava com <c>OPENAPI_EXPORT_PATH</c> definida; sem ela, não faz nada. Os módulos de teste
/// (<c>Module.*Probe</c>) saem do documento, com as rotas, as tags e os schemas que só eles usam: existem só no host
/// dos testes, nunca na API publicada.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class OpenApiDocumentExportTests(ApiFactory factory)
{
    private static readonly IModule[] Probes = [new RateLimitProbeModule(), new TenancyProbeModule(), new AuthorizationProbeModule()];

    [Fact]
    public async Task Writes_the_openapi_document_when_an_export_path_is_set()
    {
        var path = Environment.GetEnvironmentVariable("OPENAPI_EXPORT_PATH");
        if (string.IsNullOrWhiteSpace(path)) return;
        var document = await ExportableDocumentAsync();
        await File.WriteAllTextAsync(path, document.ToJsonString());
    }

    [Fact]
    public async Task Exported_document_has_no_trace_of_the_test_modules()
    {
        var document = await ExportableDocumentAsync();
        var text = document.ToJsonString();

        foreach (var probe in Probes)
        {
            text.ShouldNotContain($"/api/v1/{probe.RoutePrefix}/");
            ((JsonArray?)document["tags"] ?? []).ShouldNotContain(t => t!["name"]!.GetValue<string>() == probe.Name);
        }
        document["paths"]!.AsObject().ShouldContain(p => p.Key.StartsWith("/api/v1/identity/", StringComparison.Ordinal));
        foreach (var name in Schemas(document).Select(s => s.Key))
            text.ShouldContain($"\"#/components/schemas/{name}\"", customMessage: $"schema {name} sem referência");
    }

    private async Task<JsonObject> ExportableDocumentAsync()
    {
        using var client = factory.CreateClient();
        var document = JsonNode.Parse(await client.GetStringAsync("/openapi/v1.json"))!.AsObject();
        var paths = document["paths"]!.AsObject();
        foreach (var probe in Probes)
        {
            foreach (var route in paths.Select(p => p.Key).Where(r => r.StartsWith($"/api/v1/{probe.RoutePrefix}/", StringComparison.Ordinal)).ToList())
                paths.Remove(route);
            if (document["tags"] is JsonArray tags)
                foreach (var tag in tags.Where(t => t?["name"]?.GetValue<string>() == probe.Name).ToList())
                    tags.Remove(tag);
        }
        RemoveUnreferencedSchemas(document);
        return document;
    }

    /// <summary>
    /// Tira os schemas que nenhuma rota restante alcança, direta ou indiretamente: os dos módulos de teste ficariam
    /// soltos no documento depois de as rotas saírem.
    /// </summary>
    private static void RemoveUnreferencedSchemas(JsonObject document)
    {
        var schemas = Schemas(document);
        if (schemas.Count == 0) return;
        var withoutSchemas = document.DeepClone().AsObject();
        withoutSchemas["components"]?.AsObject().Remove("schemas");
        var reachable = new HashSet<string>(StringComparer.Ordinal);
        var pending = new Queue<string>(References(withoutSchemas.ToJsonString()));
        while (pending.TryDequeue(out var name))
        {
            if (!reachable.Add(name) || schemas[name] is not { } schema) continue;
            foreach (var next in References(schema.ToJsonString())) pending.Enqueue(next);
        }
        foreach (var name in schemas.Select(s => s.Key).Where(n => !reachable.Contains(n)).ToList())
            schemas.Remove(name);
    }

    private static JsonObject Schemas(JsonObject document) =>
        document["components"]?["schemas"]?.AsObject() ?? [];

    private static IEnumerable<string> References(string json)
    {
        const string prefix = "\"#/components/schemas/";
        for (var index = json.IndexOf(prefix, StringComparison.Ordinal); index >= 0; index = json.IndexOf(prefix, index + 1, StringComparison.Ordinal))
        {
            var start = index + prefix.Length;
            yield return json[start..json.IndexOf('"', start)];
        }
    }
}
