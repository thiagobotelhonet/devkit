using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using Shared.Contracts.Identity;

namespace Shared.WebHost.Security;
public static class OidcAuthenticationExtensions
{
    /// <summary>Marca, em <c>HttpContext.Items</c>, que a falha foi de conta local inexistente ou desativada.</summary>
    private const string LocalAccountNotActiveItem = "Oidc.LocalAccountNotActive";

    public static void AddOidcAuthentication(this IHostApplicationBuilder builder)
    {
        var section = builder.Configuration.GetSection(OidcOptions.Section);
        var settings = (section.Get<OidcOptions>() ?? new()).Normalize();
        if (!Uri.TryCreate(settings.Authority, UriKind.Absolute, out var uri) ||
            (uri.Scheme != "https" && !(builder.Environment.IsDevelopment() && uri.Scheme == "http")) ||
            settings.Authority.EndsWith('/') || string.IsNullOrWhiteSpace(settings.Audience) ||
            settings.MaxAccessTokenLifetimeSeconds < 60 || settings.MaxAccessTokenLifetimeSeconds > (builder.Environment.IsDevelopment() ? 21600 : 600) ||
            (settings.RequireTokenType && string.IsNullOrWhiteSpace(settings.TokenType)) ||
            (!builder.Environment.IsDevelopment() && !settings.RequireHttpsMetadata))
            throw new InvalidOperationException("Configure Oidc:Authority HTTPS (sem barra final), Audience, TokenType e validade máxima entre 60 e 600 segundos (até 21600 em desenvolvimento).");
        if (!string.IsNullOrWhiteSpace(settings.BackchannelAddress) &&
            (!builder.Environment.IsDevelopment() || !Uri.TryCreate(settings.BackchannelAddress, UriKind.Absolute, out var backchannel) ||
             backchannel.Scheme is not ("http" or "https")))
            throw new InvalidOperationException("Oidc:BackchannelAddress só é aceito em desenvolvimento, com URL http(s) válida.");
        // Com a recusa da RN-AUT-01 ligada, uma lista de perfis sem Administrator deixaria todo mundo de fora, sem aviso.
        if (settings.RequireAdministratorRole && !settings.AllowedRoles.Contains(DefaultRoles.Administrator, StringComparer.Ordinal))
            throw new InvalidOperationException("Oidc:AllowedRoles precisa incluir Administrator enquanto Oidc:RequireAdministratorRole estiver ligado.");
        var roleMapper = new RoleClaimMapper(settings);
        builder.Services.Configure<OidcOptions>(section);
        builder.Services.PostConfigure<OidcOptions>(options => options.Normalize());
        builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
        {
            o.Authority = settings.Authority;
            o.Audience = settings.Audience;
            o.RequireHttpsMetadata = settings.RequireHttpsMetadata;
            o.MapInboundClaims = false;
            o.SaveToken = false;
            o.IncludeErrorDetails = false;
            if (!string.IsNullOrWhiteSpace(settings.BackchannelAddress))
                o.BackchannelHttpHandler = new BackchannelRewriteHandler(new Uri(settings.BackchannelAddress), new Uri(settings.Authority).Host);
            o.TokenValidationParameters = new()
            {
                ValidateIssuer = true, ValidIssuer = settings.Authority,
                ValidateAudience = true, ValidAudience = settings.Audience,
                ValidateIssuerSigningKey = true, RequireSignedTokens = true,
                ValidateLifetime = true, RequireExpirationTime = true,
                ValidAlgorithms = [SecurityAlgorithms.RsaSha256, SecurityAlgorithms.RsaSha384, SecurityAlgorithms.RsaSha512],
                ClockSkew = TimeSpan.FromSeconds(15), NameClaimType = "preferred_username", RoleClaimType = OidcOptions.RoleClaim
            };
            o.Events = new JwtBearerEvents
            {
                OnChallenge = async ctx =>
                {
                    if (!ctx.HttpContext.Items.ContainsKey(LocalAccountNotActiveItem)) return;
                    ctx.HandleResponse();
                    ctx.Response.Headers.WWWAuthenticate = JwtBearerDefaults.AuthenticationScheme;
                    await Results.Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Conta sem acesso.",
                        detail: "A conta não tem acesso ativo.", type: "urn:problem:" + IdentityErrorCodes.LocalAccountNotActive,
                        extensions: new Dictionary<string, object?> { ["code"] = IdentityErrorCodes.LocalAccountNotActive })
                        .ExecuteAsync(ctx.HttpContext);
                },
                OnTokenValidated = async ctx =>
                {
                    var principal = ctx.Principal!;
                    var subject = principal.FindFirstValue("sub");
                    if (string.IsNullOrWhiteSpace(subject) || subject.Length > 255 ||
                        (settings.RequireTokenType && principal.FindFirstValue("typ") != settings.TokenType) ||
                        !long.TryParse(principal.FindFirstValue("iat"), out var issued) ||
                        !long.TryParse(principal.FindFirstValue("exp"), out var expires) ||
                        issued < 0 || expires <= issued || expires - issued > settings.MaxAccessTokenLifetimeSeconds ||
                        issued > DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 15)
                    {
                        ctx.Fail("Token inválido."); return;
                    }
                    var account = await ctx.HttpContext.RequestServices.GetRequiredService<IIdentityResolver>()
                        .ResolveAsync(settings.Authority, subject, ctx.HttpContext.RequestAborted);
                    if (account is null || !account.Enabled)
                    {
                        // Conta sem acesso, não sessão vencida: o desafio responde com código próprio, para o cliente
                        // não mandar a pessoa ao login de novo. Conta desativada com token revogado também cai aqui,
                        // porque renovar a sessão não resolveria.
                        ctx.HttpContext.Items[LocalAccountNotActiveItem] = true;
                        ctx.Fail("Identidade indisponível."); return;
                    }
                    if (DateTimeOffset.FromUnixTimeSeconds(issued) < account.TokensValidAfter)
                    {
                        ctx.Fail("Identidade indisponível."); return;
                    }
                    // Nunca aceitar claims internas fornecidas pelo token, mesmo que assinado.
                    foreach (var identity in principal.Identities)
                        foreach (var claim in identity.Claims.Where(c => c.Type is OidcOptions.RoleClaim or OidcOptions.UserIdClaim).ToArray())
                            identity.RemoveClaim(claim);
                    var target = (ClaimsIdentity)principal.Identity!;
                    target.AddClaim(new(OidcOptions.UserIdClaim, account.Id.ToString()));
                    if (!roleMapper.TryMap(principal, out var roles)) { ctx.Fail("Claims inválidas."); return; }
                    if (settings.RequireAdministratorRole && !roles.Contains(DefaultRoles.Administrator, StringComparer.Ordinal))
                    {
                        // Conta sem o perfil que entra nesta fase: mesma recusa da conta sem vínculo, e o front a leva à
                        // página de conta sem acesso (RN-AUT-01). O perfil retirado no provedor vale no token seguinte.
                        ctx.HttpContext.Items[LocalAccountNotActiveItem] = true;
                        ctx.Fail("Identidade sem acesso."); return;
                    }
                    foreach (var role in roles)
                        target.AddClaim(new(OidcOptions.RoleClaim, role));
                }
            };
        });
    }
}
