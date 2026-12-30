import { Link } from "@tanstack/react-router"
import { AppBrand } from "@/shared/components/app-brand"
import { NavMain } from "@/shared/components/nav-main"
import { NavUser, type NavUserProfile } from "@/shared/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/shared/components/ui/sidebar"

export function AppSidebar({
  user,
  roles,
  onSignOut,
}: {
  user: NavUserProfile
  /* Os perfis do /me, que escolhem os itens do menu (ROT-11). */
  roles: string[]
  onSignOut: () => void
}) {
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
              render={
                <Link
                  to="/"
                  activeOptions={{ exact: true, includeSearch: false }}
                />
              }
              onClick={() => setOpenMobile(false)}
            >
              <AppBrand />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain roles={roles} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} onSignOut={onSignOut} />
      </SidebarFooter>
    </Sidebar>
  )
}
