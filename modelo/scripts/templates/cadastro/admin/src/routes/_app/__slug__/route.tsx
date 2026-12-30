import { createFileRoute, redirect } from "@tanstack/react-router"
import { isAdministrator } from "@/features/auth/types/auth.schemas"

/* Vale para todas as telas de {{plural}}. É conforto: quem protege é a API (SEG-03). */
export const Route = createFileRoute("/_app/{{slug}}")({
  beforeLoad: ({ context }) => {
    if (!isAdministrator(context.user.roles))
      throw redirect({ to: "/sem-acesso", replace: true })
  },
})
