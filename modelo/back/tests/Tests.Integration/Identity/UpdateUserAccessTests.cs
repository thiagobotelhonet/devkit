using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Shared;
using Shared.Contracts.Identity;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Identity;

/// <summary>
/// Desativar encerra as sessões sempre: o corte de tokens não depende do <c>revokeTokens</c> do corpo, que continua
/// aceito e só vale para a conta ativa. Sem isso, um token emitido antes da desativação voltaria a valer na reativação.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class UpdateUserAccessTests(ApiFactory factory)
{
    private static readonly TimeSpan Precision = TimeSpan.FromMilliseconds(1);

    [Fact]
    public async Task Deactivation_revokes_the_tokens_even_with_revoke_tokens_false()
    {
        var subject = "access-target|" + Guid.NewGuid();
        var id = await factory.CreateIdentityAsync(subject);
        // Token que o provedor já entregou antes da desativação: é o que a desativação precisa cortar.
        using var target = Client(TestToken.Generate(DefaultRoles.User, subject: subject, issuedAt: DateTimeOffset.UtcNow.AddSeconds(-5)));
        (await target.GetAsync("/api/v1/identity/users/me")).StatusCode.ShouldBe(HttpStatusCode.OK);
        using var admin = factory.AuthenticatedClient();

        using var deactivated = await admin.PutAsJsonAsync(Access(id), new { isActive = false, revokeTokens = false });

        deactivated.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await deactivated.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("isActive").GetBoolean().ShouldBeFalse();
        var cut = body.GetProperty("tokensValidAfter").GetDateTimeOffset();
        cut.ShouldBeGreaterThan(DateTimeOffset.UtcNow.AddMinutes(-1));
        (await TokensValidAfterAsync(id)).ShouldBe(cut, Precision);

        using var reactivated = await admin.PutAsJsonAsync(Access(id), new { isActive = true, revokeTokens = false });
        reactivated.StatusCode.ShouldBe(HttpStatusCode.OK);
        // Reativada, a conta não devolve a validade ao token emitido antes da desativação.
        (await target.GetAsync("/api/v1/identity/users/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Reactivation_with_revoke_tokens_false_keeps_the_token_cut()
    {
        var id = await factory.CreateIdentityAsync("access-keep|" + Guid.NewGuid());
        using var admin = factory.AuthenticatedClient();
        using var deactivated = await admin.PutAsJsonAsync(Access(id), new { isActive = false, revokeTokens = false });
        var cut = (await deactivated.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("tokensValidAfter").GetDateTimeOffset();

        using var response = await admin.PutAsJsonAsync(Access(id), new { isActive = true, revokeTokens = false });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("isActive").GetBoolean().ShouldBeTrue();
        body.GetProperty("tokensValidAfter").GetDateTimeOffset().ShouldBe(cut, Precision);
    }

    /// <summary>Encerrar sessões com a confirmação aberta desde antes da desativação não devolve o acesso à pessoa.</summary>
    [Fact]
    public async Task RN_UP_47_ending_sessions_never_reactivates_a_deactivated_account()
    {
        var id = await factory.CreateIdentityAsync("access-ended|" + Guid.NewGuid());
        using var admin = factory.AuthenticatedClient();
        using var deactivated = await admin.PutAsJsonAsync(Access(id), new { isActive = false, revokeTokens = false });
        var cut = (await deactivated.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("tokensValidAfter").GetDateTimeOffset();

        using var response = await admin.PutAsJsonAsync(Access(id), new { isActive = true, revokeTokens = true });

        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString().ShouldBe("Identity.NotActive");
        (await factory.WithServiceAsync(async sp =>
            (await sp.GetRequiredService<IdentityDbContext>().Users.AsNoTracking().SingleAsync(u => u.Id == id)).IsActive)).ShouldBeFalse();
        (await TokensValidAfterAsync(id)).ShouldBe(cut, Precision);
    }

    [Fact]
    public async Task RN_UP_47_ending_sessions_of_an_active_account_moves_the_token_cut_forward()
    {
        var id = await factory.CreateIdentityAsync("access-move|" + Guid.NewGuid());
        var before = await TokensValidAfterAsync(id);
        using var admin = factory.AuthenticatedClient();

        using var response = await admin.PutAsJsonAsync(Access(id), new { isActive = true, revokeTokens = true });

        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("isActive").GetBoolean().ShouldBeTrue();
        body.GetProperty("tokensValidAfter").GetDateTimeOffset().ShouldBeGreaterThan(before);
    }

    private static string Access(Guid id) => $"/api/v1/identity/users/{id}/access";

    private HttpClient Client(string token)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", token);
        return client;
    }

    private Task<DateTimeOffset> TokensValidAfterAsync(Guid id) => factory.WithServiceAsync(async sp =>
        (await sp.GetRequiredService<IdentityDbContext>().Users.AsNoTracking().SingleAsync(u => u.Id == id)).TokensValidAfter);
}
