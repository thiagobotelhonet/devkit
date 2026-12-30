using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Security;

/// <summary>
/// Corpo ou parâmetro que não pode ser lido (JSON malformado, campo com tipo errado, número que não converte) é erro de
/// quem chama: 400 com o código estável <c>InvalidRequest</c> em qualquer ambiente, e não o 500 do handler de exceções.
/// A resposta não repete o valor recebido. 413 e 415 também levam código próprio.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class MalformedRequestBodyTests(ApiFactory factory)
{
    private const string Users = "/api/v1/identity/users";

    [Theory]
    [InlineData("{ \"subject\": ")]
    [InlineData("{ \"subject\": 12345 }")]
    [InlineData("[\"12345\"]")]
    public async Task Unreadable_body_is_a_bad_request_with_a_stable_code(string json)
    {
        using var admin = factory.AuthenticatedClient();
        using var content = new StringContent(json, Encoding.UTF8, "application/json");

        using var response = await admin.PostAsync(Users, content);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadAsStringAsync();
        body.ShouldNotContain("12345");
        var problem = await TestProblemDetails.ReadAsync(response);
        problem.Code.ShouldBe("InvalidRequest");
        problem.Title.ShouldBe("Requisição inválida");
        TypeOf(body).ShouldBe("urn:problem:InvalidRequest");
    }

    [Fact]
    public async Task Query_parameter_that_does_not_convert_is_a_bad_request_with_a_stable_code()
    {
        using var admin = factory.AuthenticatedClient();

        using var response = await admin.GetAsync(Users + "?page=abc");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("InvalidRequest");
    }

    [Fact]
    public async Task Body_with_an_unsupported_content_type_has_its_own_code()
    {
        using var admin = factory.AuthenticatedClient();
        using var content = new StringContent("subject=abc", Encoding.UTF8, "text/plain");

        using var response = await admin.PostAsync(Users, content);

        response.StatusCode.ShouldBe(HttpStatusCode.UnsupportedMediaType);
        var problem = await TestProblemDetails.ReadAsync(response);
        problem.Code.ShouldBe("UnsupportedMediaType");
        problem.Title.ShouldBe("Tipo de conteúdo não suportado");
    }

    /// <summary>
    /// O 413 nasce no Kestrel (<c>MaxRequestBodySize</c>), que o servidor de teste não tem. O código vem do
    /// <c>CustomizeProblemDetails</c>, conferido aqui pelo mesmo serviço que o pipeline usa.
    /// </summary>
    [Fact]
    public async Task Request_too_large_has_its_own_code()
    {
        var problem = await factory.WithServiceAsync(async services =>
        {
            var context = new DefaultHttpContext { RequestServices = services };
            context.Response.Body = new MemoryStream();
            context.Response.StatusCode = StatusCodes.Status413PayloadTooLarge;
            var written = await services.GetRequiredService<IProblemDetailsService>().TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = context,
                ProblemDetails = new ProblemDetails { Status = StatusCodes.Status413PayloadTooLarge },
            });
            written.ShouldBeTrue();
            context.Response.Body.Position = 0;
            using var document = await JsonDocument.ParseAsync(context.Response.Body);
            return document.RootElement.Clone();
        });

        problem.GetProperty("code").GetString().ShouldBe("RequestTooLarge");
        problem.GetProperty("type").GetString().ShouldBe("urn:problem:RequestTooLarge");
        problem.GetProperty("title").GetString().ShouldBe("Corpo da requisição muito grande");
        problem.GetProperty("detail").GetString().ShouldBe("O arquivo ou o conteúdo enviado é maior que o permitido.");
    }

    /// <summary>
    /// O padrão do ASP.NET Core muda com o ambiente (lança a exceção só em Development). Este host roda em Production para
    /// provar que o 400 com código vale lá também.
    /// </summary>
    [Fact]
    public async Task Unreadable_body_is_a_bad_request_with_a_stable_code_outside_development()
    {
        await using var production = await factory.ProductionAsync();
        using var admin = production.CreateClient();
        admin.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate());
        using var content = new StringContent("{ \"subject\": 12345 }", Encoding.UTF8, "application/json");

        using var response = await admin.PostAsync(Users, content);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await TestProblemDetails.ReadAsync(response)).Code.ShouldBe("InvalidRequest");
    }

    private static string? TypeOf(string body)
    {
        using var document = JsonDocument.Parse(body);
        return document.RootElement.TryGetProperty("type", out var type) ? type.GetString() : null;
    }
}
