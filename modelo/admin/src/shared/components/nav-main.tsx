import { Link, useMatchRoute } from "@tanstack/react-router"
import { navigation } from "@/config/navigation"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/shared/components/ui/sidebar"

export function NavMain({ roles }: { roles: string[] }) {
  const matchRoute = useMatchRoute()
  const { setOpenMobile } = useSidebar()
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <nav aria-label="Principal">
          <SidebarMenu>
            {navigation
              .filter(
                ({ requiredRole }) =>
                  !requiredRole || roles.includes(requiredRole)
              )
              .map(({ title, to, icon: Icon }) => {
                const exact = to === "/"
                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      tooltip={title}
                      isActive={Boolean(matchRoute({ to, fuzzy: !exact }))}
                      render={
                        <Link
                          to={to}
                          activeOptions={{ exact, includeSearch: false }}
                        />
                      }
                      onClick={() => setOpenMobile(false)}
                    >
                      <Icon />
                      <span>{title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
          </SidebarMenu>
        </nav>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
