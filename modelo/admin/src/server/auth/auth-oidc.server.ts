import {
  allowInsecureRequests,
  type Configuration,
  type CustomFetch,
  customFetch,
  discovery,
} from "openid-client"
import type { AuthConfig } from "./auth-config.server"

const configurations = new Map<string, Promise<Configuration>>()

/** A configuração do Keycloak descoberta, buscada uma vez por emissor e client. */
export function getOidcConfiguration(config: AuthConfig) {
  const key = `${config.issuer.href} ${config.clientId}`
  let configuration = configurations.get(key)

  if (!configuration) {
    configuration = discover(config).catch((error: unknown) => {
      configurations.delete(key)
      throw error
    })
    configurations.set(key, configuration)
  }

  return configuration
}

async function discover(config: AuthConfig) {
  const keycloakFetch = fetchThroughNetworkUrl(config)
  const configuration = await discovery(
    config.issuer,
    config.clientId,
    config.clientSecret,
    undefined,
    {
      [customFetch]: keycloakFetch,
      execute:
        config.issuer.protocol === "http:" ? [allowInsecureRequests] : [],
    }
  )
  configuration[customFetch] = keycloakFetch
  return configuration
}

/**
 * O emissor precisa continuar o endereço público (a API o confere), mas no
 * desenvolvimento este servidor não resolve `identity.localhost`. As chamadas
 * vão para o endereço de rede e mantêm o host público no cabeçalho Host, como
 * fazem os scripts locais do repositório.
 */
function fetchThroughNetworkUrl({
  issuer,
  keycloakNetworkUrl,
}: AuthConfig): CustomFetch {
  return (url, options) => {
    const target = new URL(url)

    if (!keycloakNetworkUrl || target.origin !== issuer.origin) {
      return fetch(target, options as RequestInit)
    }

    const headers = { ...options.headers, host: target.host }
    target.protocol = keycloakNetworkUrl.protocol
    target.host = keycloakNetworkUrl.host
    return fetch(target, { ...options, headers } as RequestInit)
  }
}
