import { randomBytes } from "node:crypto"

/** O código de uma visita: só o script que o traz roda na página (A05). */
export function createNonce() {
  return randomBytes(16).toString("base64")
}

/**
 * O que o navegador aceita numa página do painel (A02): script só deste endereço e com o código desta visita, nenhuma
 * página de fora por cima desta e nenhum envio para outro site.
 *
 * O estilo aceita o embutido porque os avisos (sonner) e o Base UI escrevem o deles na página. O `form-action` leva o
 * Keycloak porque a saída é um formulário que termina lá, e o Chrome confere também para onde o envio é levado.
 */
export function contentSecurityPolicy(nonce: string, issuer?: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    ["form-action 'self'", originOf(issuer)].filter(Boolean).join(" "),
    "frame-ancestors 'none'",
  ].join("; ")
}

/** Para o que não é página: arquivo, resposta da API, erro. Nada disso carrega coisa alguma. */
const nothingAllowed = "default-src 'none'; frame-ancestors 'none'"

const always = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  // Não `no-referrer`: com ele o navegador manda `Origin: null` no formulário de sair, e o servidor recusa.
  "referrer-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
}

const oneYear = 365 * 24 * 60 * 60

/** Põe os cabeçalhos em qualquer resposta deste servidor, sem trocar os que a API já mandou. */
export function withSecurityHeaders(
  response: Response,
  { nonce, appOrigin, issuer }: SecurityContext
) {
  const answer = writable(response)
  const { headers } = answer
  for (const [name, value] of Object.entries(always)) {
    if (!headers.has(name)) headers.set(name, value)
  }
  if (!headers.has("content-security-policy")) {
    const isPage = headers.get("content-type")?.startsWith("text/html")
    headers.set(
      "content-security-policy",
      isPage ? contentSecurityPolicy(nonce, issuer) : nothingAllowed
    )
  }
  // Só com HTTPS no endereço do painel: em HTTP o navegador ignora, e o local não tem HTTPS.
  if (appOrigin?.startsWith("https://")) {
    headers.set("strict-transport-security", `max-age=${oneYear}`)
  }
  return answer
}

/** O redirecionamento pronto do JavaScript (`Response.redirect`) não deixa mexer nos cabeçalhos: aí vale uma cópia. */
function writable(response: Response) {
  try {
    response.headers.delete("server")
    return response
  } catch {
    return new Response(response.body, response)
  }
}

export type SecurityContext = {
  nonce: string
  appOrigin?: string
  issuer?: string
}

function originOf(address?: string) {
  return address && URL.canParse(address) ? new URL(address).origin : undefined
}
