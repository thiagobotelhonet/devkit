using System.Net;
using System.Text.RegularExpressions;
using Shared.Contracts.Authorization;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Authorization;

/// <summary>
/// A recusa não diz qual condição falhou: todas respondem o mesmo status, o mesmo código e o mesmo corpo. É isso que
/// impede a resposta de revelar quais tenants, módulos e telas existem (ADR-021).
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ScreenDenialUniformityTests(ApiFactory factory)
{
    [Fact]
    public async Task The_denials_are_indistinguishable()
    {
        var denials = new List<(string Condition, HttpStatusCode Status, string? Code, string Body)>
        {
            await DenialAsync("sem vínculo ativo", (tenants, _) => tenants.Bravo),
            await DenialAsync("sem acesso à tela", (tenants, _) => tenants.Alpha),
            await DenialAsync("escrita com Leitura", (tenants, ana) =>
            {
                factory.GrantScreen(ana, tenants.Alpha, ScreenAccess.Read);
                return tenants.Alpha;
            }),
        };

        denials.Select(d => d.Status).Distinct().ShouldHaveSingleItem().ShouldBe(HttpStatusCode.Forbidden);
        denials.Select(d => d.Code).Distinct().ShouldHaveSingleItem().ShouldBe("Authorization.ResourceDenied");
        // O corpo inteiro também: um detalhe diferente por condição já seria um canal de informação.
        denials.Select(d => d.Body).Distinct().Count().ShouldBe(1,
            "As recusas precisam ter o mesmo corpo: " + string.Join(" | ", denials.Select(d => $"{d.Condition}: {d.Body}")));
    }

    /// <summary>Monta um cenário novo, aplica a preparação da condição e devolve a resposta recusada.</summary>
    private async Task<(string, HttpStatusCode, string?, string)> DenialAsync(string condition,
        Func<TenancyScenario.Tenants, TenancyScenario.Member, Guid> arrange)
    {
        var tenants = TenancyScenario.NewTenants();
        using var ana = await factory.MemberAsync(tenants.Alpha);

        var tenant = arrange(tenants, ana);

        using var response = await ana.Client.WriteProbeScreenAsync(tenant, "Pedido " + Guid.NewGuid().ToString("N")[..6]);
        var body = await response.Content.ReadAsStringAsync();
        var code = (await TestProblemDetails.ReadAsync(response)).Code;
        return (condition, response.StatusCode, code, Normalize(body));
    }

    /// <summary>
    /// O ProblemDetails carrega o identificador da requisição, que muda a cada chamada: comparar o corpo exige tirá-lo,
    /// senão a comparação acusaria diferença onde não há.
    /// </summary>
    private static string Normalize(string body) =>
        Regex.Replace(body, "\"(requestId|traceId)\":\"[^\"]*\"", "\"$1\":\"*\"");
}
