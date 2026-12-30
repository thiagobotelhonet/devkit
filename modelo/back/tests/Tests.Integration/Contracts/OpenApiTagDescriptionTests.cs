using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Shared.WebHost.Modules;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Contracts;

/// <summary>
/// A descrição de cada módulo (<c>IModule.Description</c>) e a da tag Operations chegam ao documento OpenAPI. Os
/// endpoints já criam a tag por <c>WithTags</c>; a descrição precisa ser escrita nessa tag, não numa segunda.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class OpenApiTagDescriptionTests(ApiFactory factory)
{
    [Fact]
    public async Task Each_module_tag_carries_the_module_description()
    {
        var tags = await TagsAsync();
        var modules = factory.Services.GetRequiredService<IReadOnlyList<IModule>>();

        modules.ShouldNotBeEmpty();
        foreach (var module in modules)
        {
            tags.Count(t => t.Name == module.Name).ShouldBe(1, $"tag {module.Name} repetida ou ausente");
            tags.Single(t => t.Name == module.Name).Description.ShouldBe(module.Description);
        }
    }

    [Fact]
    public async Task Operations_tag_explains_the_outbox_routes()
    {
        var tags = await TagsAsync();

        tags.Count(t => t.Name == "Operations").ShouldBe(1);
        var description = tags.Single(t => t.Name == "Operations").Description;
        description.ShouldNotBeNullOrWhiteSpace();
        description.ShouldContain("Outbox");
        description.ShouldContain("`Administrator`");
    }

    [Fact]
    public async Task Operations_routes_are_described()
    {
        using var client = factory.CreateClient();
        var paths = (await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json")).GetProperty("paths");

        foreach (var (path, verb) in new[]
                 {
                     ("/api/v1/operations/outbox", "get"),
                     ("/api/v1/operations/outbox/{module}/dead-letters", "get"),
                     ("/api/v1/operations/outbox/{module}/{id}/replay", "post"),
                 })
            paths.GetProperty(path).GetProperty(verb).GetProperty("description").GetString().ShouldNotBeNullOrWhiteSpace();
    }

    private async Task<(string? Name, string? Description)[]> TagsAsync()
    {
        using var client = factory.CreateClient();
        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json");
        return document.GetProperty("tags").EnumerateArray()
            .Select(t => (t.GetProperty("name").GetString(), t.TryGetProperty("description", out var d) ? d.GetString() : null))
            .ToArray();
    }
}
