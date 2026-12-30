using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Reliability;

/// <summary>
/// Paginação compartilhada (<c>ToPagedResultAsync</c>) com PostgreSQL real: página além do fim devolve lista vazia, nunca
/// 500 nem outra página, mesmo quando o deslocamento passa do limite de <see cref="int"/>.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class PagingTests(ApiFactory factory)
{
    [Theory]
    [InlineData("/api/v1/identity/users")]
    [InlineData("/api/v1/audit/records")]
    public async Task Page_beyond_the_end_returns_an_empty_page(string route)
    {
        using var client = factory.AuthenticatedClient();

        // Em int, (page - 1) * size daria -200 e -40 (OFFSET negativo, recusado pelo PostgreSQL) e, no último caso,
        // daria a volta até 0, devolvendo a primeira página.
        foreach (var (page, size) in new[] { (1_000, 100), (int.MaxValue, 100), (int.MaxValue, 20), (67_108_865, 64) })
        {
            using var response = await client.GetAsync($"{route}?page={page}&pageSize={size}");

            response.StatusCode.ShouldBe(HttpStatusCode.OK, $"page={page}&pageSize={size}");
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            body.GetProperty("items").GetArrayLength().ShouldBe(0, $"page={page}&pageSize={size}");
            body.GetProperty("page").GetInt32().ShouldBe(page);
            body.GetProperty("pageSize").GetInt32().ShouldBe(size);
            body.GetProperty("total").GetInt64().ShouldBeGreaterThanOrEqualTo(0);
        }
    }
}
