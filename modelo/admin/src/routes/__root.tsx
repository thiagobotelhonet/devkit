import type { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  ScriptOnce,
  Scripts,
  useRouter,
} from "@tanstack/react-router"
import { type ReactNode, useEffect } from "react"
import { Toaster } from "sonner"
import { appConfig } from "@/config/app"
import { isLeavingToSignIn } from "@/features/auth/api/auth.navigation"
import {
  discardSession,
  isSigningOut,
  sanitizeReturnTo,
  startSignIn,
} from "@/features/auth/api/auth.services"
import { accessRevokedEvent, sessionExpiredEvent } from "@/shared/api/client"
import { ErrorPage, NotFoundPage } from "@/shared/components/error-page"
import { themeBootScript, useTheme } from "@/shared/components/theme-provider"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { documentTitle } from "@/shared/lib/page-title"
import appCss from "../app.css?url"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: ({ matches }) => ({
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "color-scheme", content: "light dark" },
        { title: documentTitle(matches) },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      ],
    }),
    shellComponent: RootDocument,
    component: Root,
    notFoundComponent: NotFoundPage,
    errorComponent: ErrorPage,
  }
)

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang={appConfig.locale} suppressHydrationWarning>
      <head>
        <ScriptOnce>{themeBootScript}</ScriptOnce>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function Root() {
  const router = useRouter()
  const { queryClient } = Route.useRouteContext()
  const { theme } = useTheme()
  useEffect(() => {
    /* A sessão terminou: direto à página de entrada, pedindo a senha, de volta
       ao que a ação pedia, sem mensagem (RN-AUT-22). */
    const expire = () => {
      /* Durante a saída, o 401 é dela: o destino é o da saída (RN-AUT-20). */
      if (isSigningOut(queryClient) || isLeavingToSignIn()) return
      const returnTo = sanitizeReturnTo(router.state.location.href)
      void discardSession(queryClient).then(() =>
        startSignIn({ returnTo, prompt: "login" })
      )
    }
    const revoke = () => {
      if (isSigningOut(queryClient)) return
      void discardSession(queryClient).then(async () => {
        await router.navigate({ to: "/sem-acesso", replace: true })
        await router.invalidate()
      })
    }
    window.addEventListener(sessionExpiredEvent, expire)
    window.addEventListener(accessRevokedEvent, revoke)
    return () => {
      window.removeEventListener(sessionExpiredEvent, expire)
      window.removeEventListener(accessRevokedEvent, revoke)
    }
  }, [queryClient, router])
  return (
    <TooltipProvider>
      <Outlet />
      <Toaster theme={theme} richColors position="bottom-right" />
    </TooltipProvider>
  )
}
