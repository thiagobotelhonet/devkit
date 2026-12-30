import { createFileRoute } from "@tanstack/react-router"
import { sessionUser } from "@/server/auth/auth-flow.server"
// Instala o store de sessões com que o fluxo de login roda.
import "@/server/auth/auth-session-store-composition.server"

export const Route = createFileRoute("/auth/session")({
  server: {
    handlers: {
      GET: ({ request }) => sessionUser(request),
    },
  },
})
