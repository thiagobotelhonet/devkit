import { BlockList, isIP } from "node:net"

const placeholderOrigin = "http://devkit-produto.invalid"

/** Tamanho máximo do `returnTo` guardado, antes e depois de normalizar: cada tentativa de login o guarda. */
export const maxReturnToLength = 2048

/**
 * Para onde ir depois do login: só um caminho deste app, nunca outro site
 * (redirecionamento aberto) nem as rotas do próprio login (laço sem fim).
 */
export function sanitizeReturnTo(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/"
  if (value.includes("\\") || value.length > maxReturnToLength) return "/"

  const url = new URL(value, placeholderOrigin)
  const pathname = url.pathname.toLowerCase()
  if (
    url.origin !== placeholderOrigin ||
    pathname.startsWith("/auth/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    // A página da saída que falhou: voltar a ela depois de entrar pediria uma saída que não falhou (RN-AUT-26).
    pathname === "/saida" ||
    pathname.startsWith("/saida/")
  ) {
    return "/"
  }

  const returnTo = `${url.pathname}${url.search}${url.hash}`
  return returnTo.length > maxReturnToLength ? "/" : returnTo
}

/** Barreira de CSRF para requisições que mudam alguma coisa. */
export function isSameOriginRequest(request: Request, appOrigin: string) {
  const origin = request.headers.get("origin")
  if (origin) return origin === appOrigin

  return request.headers.get("sec-fetch-site") === "same-origin"
}

/** O endereço da API para o caminho repassado, recusado se sair de `/api/`. */
export function apiTarget(apiUrl: URL, splat: string, search: string) {
  const target = new URL(`/api/${splat}${search}`, apiUrl)
  return target.pathname.startsWith("/api/") ? target : undefined
}

const requestHeadersKeptHere = new Set([
  "authorization",
  "cookie",
  "host",
  "origin",
  "referer",
  "connection",
  "keep-alive",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "accept-encoding",
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  // Outros cabeçalhos de endereço que quem chama pode escrever. A API não lê
  // nenhum hoje; descartá-los fecha a janela antes que algo confie neles.
  "x-real-ip",
  "cf-connecting-ip",
  "true-client-ip",
])

/**
 * O endereço de quem chama, a partir do da conexão. Quando a conexão vem do
 * proxy da borda (`TRUSTED_PROXY_IP`), quem chama é o último item do
 * `x-forwarded-for`, o que aquele proxy escreveu; os anteriores vieram do
 * navegador e podem ser forjados. De qualquer outra conexão, o cabeçalho é
 * ignorado.
 */
export function callerAddress(
  headers: Headers,
  connectionIp: string | undefined,
  trustedProxyIp: string | undefined
) {
  if (
    !connectionIp ||
    !trustedProxyIp ||
    !sameAddress(connectionIp, trustedProxyIp)
  ) {
    return connectionIp
  }

  const recorded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
  return recorded && isIP(recorded) ? recorded : connectionIp
}

/**
 * A origem de uma tentativa de login, para a cota por origem do store. IPv4 é
 * o próprio endereço, também quando escrito como IPv6 (`::ffff:203.0.113.7`);
 * IPv6 vira o bloco /64 dele, porque quem tem um endereço costuma ter o bloco.
 */
export function loginAttemptOrigin(ip: string | undefined) {
  const family = ip ? isIP(ip) : 0
  if (!ip || family === 0) return "unknown"
  if (family === 4) return ip

  // O id de zona (`%eth0`) não faz parte do endereço, e o `URL` o recusa.
  const groups = ipv6Groups(ip.split("%")[0] ?? ip)
  if (!groups) return ip

  // IPv4 mapeado (::ffff:a.b.c.d) em qualquer grafia: o `URL` passa a parte
  // IPv4 para hexadecimal, então a conferência vai pelos grupos.
  const [high = "0", low = "0"] = groups.slice(6)
  if (
    groups.slice(0, 5).every((group) => group === "0") &&
    groups[5] === "ffff"
  ) {
    const word = (Number.parseInt(high, 16) << 16) | Number.parseInt(low, 16)
    return [24, 16, 8, 0].map((shift) => (word >>> shift) & 255).join(".")
  }

  return `${groups.slice(0, 4).join(":")}::/64`
}

function ipv6Groups(ip: string) {
  let host: string
  try {
    host = new URL(`http://[${ip}]`).hostname.slice(1, -1)
  } catch {
    return undefined
  }

  const [head = "", tail] = host.split("::")
  const start = head ? head.split(":") : []
  const end = tail ? tail.split(":") : []
  const zeros = tail === undefined ? [] : Array(8 - start.length - end.length)
  return [...start, ...zeros.fill("0"), ...end]
}

/** Compara endereços, não texto: um endereço tem várias grafias. */
function sameAddress(ip: string, trustedProxyIp: string) {
  const trusted = new BlockList()
  trusted.addAddress(trustedProxyIp, ipFamily(trustedProxyIp))
  try {
    return trusted.check(ip, ipFamily(ip))
  } catch {
    return false
  }
}

function ipFamily(ip: string) {
  return isIP(ip) === 6 ? "ipv6" : "ipv4"
}

/**
 * Os cabeçalhos do navegador sem os cookies dele, mais o access token e o
 * endereço de quem chama. O `x-forwarded-for` do próprio navegador nunca é
 * copiado (está na lista acima); o endereço é escrito depois da cópia.
 */
export function forwardedRequestHeaders(
  headers: Headers,
  accessToken: string,
  callerIp?: string
) {
  const forwarded = new Headers()

  for (const [name, value] of headers) {
    if (!requestHeadersKeptHere.has(name)) forwarded.set(name, value)
  }

  forwarded.set("authorization", `Bearer ${accessToken}`)
  if (callerIp) forwarded.set("x-forwarded-for", callerIp)
  return forwarded
}

const responseHeadersKeptHere = new Set([
  "set-cookie",
  "connection",
  "keep-alive",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
])

/** O fetch já decodificou o corpo, então a codificação e o tamanho dele não valem mais. */
export function forwardedResponseHeaders(headers: Headers) {
  const forwarded = new Headers()

  for (const [name, value] of headers) {
    if (!responseHeadersKeptHere.has(name)) forwarded.set(name, value)
  }

  return forwarded
}

/** O que vai para o log do servidor numa falha: só a mensagem de um Error, nunca uma resposta de token lançada. */
export function loggableError(error: unknown) {
  return error instanceof Error ? error.message : "non-Error value thrown"
}
