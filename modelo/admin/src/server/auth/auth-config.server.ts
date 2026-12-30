import { readFileSync } from "node:fs"
import { isIP } from "node:net"

const requiredVariables = [
  "KEYCLOAK_ISSUER",
  "KEYCLOAK_CLIENT_ID",
  "APP_ORIGIN",
  "API_URL",
] as const

export type AuthConfig = {
  issuer: URL
  /** Onde este servidor alcança o Keycloak quando não resolve o host do emissor. */
  keycloakNetworkUrl: URL | undefined
  clientId: string
  clientSecret: string
  appOrigin: string
  apiUrl: URL
  /** O proxy da borda cujo `x-forwarded-for` é aceito; sem ele, só a conexão vale. */
  trustedProxyIp: string | undefined
}

export class AuthConfigError extends Error {}

export function readAuthConfig(): AuthConfig {
  const missing = requiredVariables.filter((name) => !process.env[name])
  if (missing.length > 0) {
    throw new AuthConfigError(`Missing environment variables: ${missing}`)
  }

  const env = process.env as Record<(typeof requiredVariables)[number], string>
  const networkUrl = process.env.KEYCLOAK_NETWORK_URL
  const trustedProxyIp = process.env.TRUSTED_PROXY_IP || undefined
  if (trustedProxyIp && !isIP(trustedProxyIp)) {
    throw new AuthConfigError("TRUSTED_PROXY_IP is not an IP address")
  }

  return {
    issuer: new URL(env.KEYCLOAK_ISSUER),
    keycloakNetworkUrl: networkUrl ? new URL(networkUrl) : undefined,
    clientId: env.KEYCLOAK_CLIENT_ID,
    clientSecret: readClientSecret(),
    appOrigin: new URL(env.APP_ORIGIN).origin,
    apiUrl: new URL(env.API_URL),
    trustedProxyIp,
  }
}

/**
 * Em produção o segredo vem de um arquivo montado, para nunca aparecer no
 * ambiente do contêiner; em desenvolvimento, do `.env`.
 */
function readClientSecret() {
  const file = process.env.KEYCLOAK_CLIENT_SECRET_FILE
  const secret = file
    ? readSecretFile(file)
    : process.env.KEYCLOAK_CLIENT_SECRET?.trim()
  if (!secret) {
    throw new AuthConfigError(
      "Missing KEYCLOAK_CLIENT_SECRET or KEYCLOAK_CLIENT_SECRET_FILE"
    )
  }
  return secret
}

function readSecretFile(path: string) {
  try {
    return readFileSync(path, "utf8").trim()
  } catch {
    throw new AuthConfigError("KEYCLOAK_CLIENT_SECRET_FILE cannot be read")
  }
}
