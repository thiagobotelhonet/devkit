import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { KcPage } from "./kc.gen"

// Sem o Keycloak, o `pnpm dev:login` monta a página com o kcContext simulado
// dos cenários `?tela=&situacao=` (login/login-dev-context.ts).
async function resolveKcContext() {
  if (import.meta.env.DEV && window.kcContext === undefined) {
    const { getDevKcContext } = await import("./login/login-dev-context")
    return getDevKcContext(new URLSearchParams(window.location.search))
  }

  return window.kcContext
}

const container = document.getElementById("root")

if (container === null) {
  throw new Error("The page has no #root element.")
}

resolveKcContext().then((kcContext) => {
  createRoot(container).render(
    <StrictMode>
      {kcContext === undefined ? (
        <p>Esta página só abre servida pelo Keycloak.</p>
      ) : (
        <KcPage kcContext={kcContext} />
      )}
    </StrictMode>
  )
})
