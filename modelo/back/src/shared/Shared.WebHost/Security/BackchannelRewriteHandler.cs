namespace Shared.WebHost.Security;

/// <summary>
/// Só desenvolvimento local. Redireciona as chamadas ao emissor para <paramref name="target"/>, mantendo o Host original,
/// para o JwtBearer buscar a descoberta e as chaves mesmo quando o nome do emissor não resolve na máquina.
/// </summary>
internal sealed class BackchannelRewriteHandler(Uri target, string issuerHost) : DelegatingHandler(new HttpClientHandler())
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (request.RequestUri is { } uri && string.Equals(uri.Host, issuerHost, StringComparison.OrdinalIgnoreCase))
        {
            request.Headers.Host = uri.Authority;
            request.RequestUri = new UriBuilder(uri) { Scheme = target.Scheme, Host = target.Host, Port = target.Port }.Uri;
        }
        return base.SendAsync(request, cancellationToken);
    }
}
