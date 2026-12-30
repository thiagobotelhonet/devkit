import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"
import {
  useLeaveOnSignOutElsewhere,
  useSignOut,
} from "@/features/auth/api/auth.mutations"
import {
  sessionKey,
  sessionQueryOptions,
} from "@/features/auth/api/auth.queries"
import { leaveToSignIn } from "@/features/auth/api/auth.services"
import { roleLabel, type Session } from "@/features/auth/types/auth.schemas"
import { AppSidebar } from "@/shared/components/app-sidebar"
import { SiteHeader } from "@/shared/components/site-header"
import { SidebarInset, SidebarProvider } from "@/shared/components/ui/sidebar"

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const before = context.queryClient.getQueryData<Session>(sessionKey)
    const session = await context.queryClient.fetchQuery(sessionQueryOptions())
    if (session.status === "no-access")
      throw redirect({ to: "/sem-acesso", replace: true })
    /* Direto à página de entrada, sem desenhar a tela (RN-AUT-02). A sessão que
       terminou com a tela aberta pede a senha de novo (RN-AUT-22). */
    if (session.status === "signed-out")
      return leaveToSignIn({
        returnTo: location.href,
        prompt: before?.status === "signed-in" ? "login" : undefined,
      })
    return { user: session.user }
  },
  component: AppLayout,
})

function AppLayout() {
  const { user } = Route.useRouteContext()
  const { signOut } = useSignOut()
  useLeaveOnSignOutElsewhere()
  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 14)",
        } as React.CSSProperties
      }
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-background focus:p-3"
      >
        Pular para o conteúdo
      </a>
      <AppSidebar
        user={{
          name: user.userName,
          email: user.userEmail,
          role: roleLabel(user.roles),
        }}
        roles={user.roles}
        onSignOut={signOut}
      />
      {/* Fundo cinza, com os blocos brancos por cima. */}
      <SidebarInset
        id="main-content"
        tabIndex={-1}
        className="bg-canvas outline-none"
      >
        <SiteHeader />
        <div className="@container/main flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
