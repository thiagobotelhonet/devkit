import { createFileRoute } from "@tanstack/react-router"
import { getRequestIP } from "@tanstack/react-start/server"
import { startLogin } from "@/server/auth/auth-flow.server"
// Instala o store de sessões com que o fluxo de login roda.
import "@/server/auth/auth-session-store-composition.server"

// O endereço da conexão, sem `xForwardedFor`: o `callerAddress` decide se
// confia no cabeçalho.
export const Route = createFileRoute("/auth/login")({
  server: {
    handlers: {
      GET: ({ request }) => startLogin(request, getRequestIP()),
    },
  },
})
