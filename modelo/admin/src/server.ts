import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import type { ServerPlugin } from "srvx"
import {
  createNonce,
  withSecurityHeaders,
} from "./server/security/security-headers.server"

/* A entrada do servidor do painel: a que o `srvx` sobe em produção e a que o Vite usa em desenvolvimento. */

declare module "@tanstack/react-start" {
  interface Register {
    server: { requestContext: { nonce?: string } }
  }
}

function securityContext(nonce: string) {
  return {
    nonce,
    appOrigin: process.env.APP_ORIGIN,
    issuer: process.env.KEYCLOAK_ISSUER,
  }
}

/* Os arquivos prontos (`dist/client`) saem antes de chegar ao `fetch` abaixo; por isso os cabeçalhos entram também aqui,
   na frente de tudo. Em desenvolvimento quem serve os arquivos é o Vite, e isto não roda. */
const securityHeaders: ServerPlugin = (server) => {
  server.options.middleware.unshift(async (_request, next) =>
    withSecurityHeaders(await next(), securityContext(createNonce()))
  )
}

const entry = createServerEntry({
  async fetch(request) {
    // O Vite injeta script próprio na página de desenvolvimento, sem o código da visita.
    if (import.meta.env.DEV) return handler.fetch(request, { context: {} })
    const nonce = createNonce()
    const response = await handler.fetch(request, { context: { nonce } })
    return withSecurityHeaders(response, securityContext(nonce))
  },
})

export default { ...entry, plugins: [securityHeaders] }
