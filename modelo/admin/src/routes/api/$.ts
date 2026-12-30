import { createFileRoute } from "@tanstack/react-router"
import { getRequestIP } from "@tanstack/react-start/server"
import { proxyToApi } from "@/server/auth/api-proxy.server"

/**
 * O endereço da conexão é lido aqui, não no proxy: quem lê precisa do runtime
 * do servidor. Sem `xForwardedFor`, porque o primeiro item dele é escrito pelo
 * navegador; o proxy decide se confia no cabeçalho.
 */
function proxy({
  request,
  params,
}: {
  request: Request
  params: { _splat?: string }
}) {
  return proxyToApi(request, params._splat ?? "", getRequestIP())
}

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      GET: proxy,
      POST: proxy,
      PUT: proxy,
      PATCH: proxy,
      DELETE: proxy,
    },
  },
})
