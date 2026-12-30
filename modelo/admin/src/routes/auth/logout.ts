import { createFileRoute } from "@tanstack/react-router"
import { logout } from "@/server/auth/auth-flow.server"
// Instala o store de sessões com que o fluxo de login roda.
import "@/server/auth/auth-session-store-composition.server"

export const Route = createFileRoute("/auth/logout")({
  server: {
    handlers: {
      POST: ({ request }) => logout(request),
    },
  },
})
