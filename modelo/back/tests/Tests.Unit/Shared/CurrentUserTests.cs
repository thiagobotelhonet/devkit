using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Shared.WebHost.Security;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// E-mail confirmado pelo provedor (claim <c>email_verified</c>). Só o texto "true" conta; sem a claim ou sem requisição,
/// a resposta é falso, para que a regra que dependa do e-mail recuse.
/// </summary>
public sealed class CurrentUserTests
{
    [Theory]
    [InlineData("true", ClaimValueTypes.Boolean, true)]
    [InlineData("True", ClaimValueTypes.Boolean, true)]
    [InlineData("true", ClaimValueTypes.String, true)]
    [InlineData("false", ClaimValueTypes.Boolean, false)]
    [InlineData("sim", ClaimValueTypes.String, false)]
    public void EmailVerified_is_true_only_when_the_claim_says_true(string value, string type, bool expected) =>
        For(new Claim("email_verified", value, type)).EmailVerified.ShouldBe(expected);

    [Fact]
    public void EmailVerified_is_false_without_the_claim() =>
        For().EmailVerified.ShouldBeFalse();

    [Fact]
    public void EmailVerified_is_false_without_a_request() =>
        new CurrentUser(new HttpContextAccessor()).EmailVerified.ShouldBeFalse();

    private static CurrentUser For(params Claim[] claims)
    {
        var context = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "test")) };
        return new CurrentUser(new HttpContextAccessor { HttpContext = context });
    }
}
