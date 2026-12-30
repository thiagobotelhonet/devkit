import { ChevronsUpDownIcon, LogOutIcon } from "lucide-react"
import { ThemeSubmenu } from "@/shared/components/theme-submenu"
import { Avatar, AvatarFallback } from "@/shared/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/shared/components/ui/sidebar"

export type NavUserProfile = {
  name: string
  email: string
  role?: string
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase()
}

/* As iniciais repetem o nome que vem depois, então leitores de tela as pulam. */
function UserAvatar({ name }: { name: string }) {
  return (
    <Avatar aria-hidden="true">
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

function UserText({
  user,
  showRole = false,
}: {
  user: NavUserProfile
  showRole?: boolean
}) {
  return (
    <span className="grid flex-1 text-left text-sm leading-tight">
      <span className="truncate font-medium">{user.name}</span>
      <span className="truncate text-current/70 text-xs">{user.email}</span>
      {showRole && user.role && (
        <span className="truncate text-current/70 text-xs">{user.role}</span>
      )}
    </span>
  )
}

export function NavUser({
  user,
  onSignOut,
}: {
  user: NavUserProfile
  onSignOut: () => void
}) {
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-accent-foreground"
              />
            }
          >
            <UserAvatar name={user.name} />
            <UserText user={user} />
            <ChevronsUpDownIcon className="ml-auto size-4" />
          </DropdownMenuTrigger>
          {/* fixed, como o botão, que fica na barra lateral fixa. Com o
              padrão (absolute), a página que rola com o menu aberto (Usuários
              é mais alta que a janela) leva o menu e o submenu Tema para longe
              do ponteiro, e o submenu fecha antes do clique. */}
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
            positionMethod="fixed"
          >
            <DropdownMenuGroup>
              <span className="flex items-center gap-2 px-1 py-1.5">
                <UserAvatar name={user.name} />
                <DropdownMenuLabel className="flex-1 p-0 font-normal text-foreground">
                  <UserText user={user} showRole />
                </DropdownMenuLabel>
              </span>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <ThemeSubmenu />
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onSignOut}>
              <LogOutIcon />
              Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
