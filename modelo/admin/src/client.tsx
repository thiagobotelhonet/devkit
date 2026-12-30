import { StartClient } from "@tanstack/react-start/client"
import { StrictMode, startTransition } from "react"
import { hydrateRoot } from "react-dom/client"
import { syncOnlineStateOnPageShow } from "./shared/api/query-client"
import { installModuleLoadGuard } from "./shared/lib/module-load-error"
import { configureZod } from "./shared/lib/zod"

async function startMocking() {
  if (!import.meta.env.DEV || import.meta.env.MODE !== "mock") return
  const { worker, onUnhandledFrame } = await import("./mocks/browser")
  const { mockAuthClient } = await import("./mocks/auth-client")
  const { setAuthClient } = await import("@/features/auth/api/auth.navigation")
  setAuthClient(mockAuthClient)
  await worker.start({ onUnhandledFrame, quiet: true })
}

configureZod()
installModuleLoadGuard()
syncOnlineStateOnPageShow()
void startMocking().then(() =>
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>
    )
  })
)
