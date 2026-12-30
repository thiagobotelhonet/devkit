import { Link, useLocation } from "@tanstack/react-router"
import { ChevronRightIcon } from "lucide-react"
import { useId, useState } from "react"
import {
  isInside,
  type NavigationGroup,
  type NavigationLink,
  type NavigationMenu,
  navigation,
  visibleNavigation,
} from "@/config/navigation"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shared/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/shared/components/ui/sidebar"

const linkOptions = { includeSearch: false }

/* Os grupos do menu, só com as telas dos perfis de quem entrou (ROT-11). */
export function NavMain({
  roles,
  groups = navigation,
}: {
  roles: string[]
  groups?: NavigationGroup[]
}) {
  return (
    <nav aria-label="Principal">
      {visibleNavigation(roles, groups).map((group) => (
        <NavGroup key={group.title} group={group} />
      ))}
    </nav>
  )
}

function NavGroup({ group }: { group: NavigationGroup }) {
  const labelId = useId()
  return (
    <SidebarGroup>
      {/* Na barra recolhida o rótulo fica transparente por cima do item de cima, e não pode roubar o clique dele. */}
      <SidebarGroupLabel id={labelId} className="pointer-events-none">
        {group.title}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu aria-labelledby={labelId}>
          {group.items.map((item) => (
            <SidebarMenuItem key={item.title}>
              {"items" in item ? (
                <NavSubmenu menu={item} />
              ) : (
                <NavLink link={item} />
              )}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function NavLink({ link }: { link: NavigationLink }) {
  const { title, to, icon: Icon } = link
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  return (
    <SidebarMenuButton
      tooltip={title}
      isActive={isInside(pathname, to)}
      render={<Link to={to} activeOptions={linkOptions} />}
      onClick={() => setOpenMobile(false)}
    >
      <Icon />
      <span>{title}</span>
    </SidebarMenuButton>
  )
}

function NavSubmenu({ menu }: { menu: NavigationMenu }) {
  const { pathname } = useLocation()
  const { state, isMobile } = useSidebar()
  const isActive = menu.items.some((link) => isInside(pathname, link.to))
  /* Recolhida no computador, a barra não tem lugar para a lista de dentro. */
  return state === "collapsed" && !isMobile ? (
    <NavSubmenuDropdown menu={menu} isActive={isActive} />
  ) : (
    <NavSubmenuList menu={menu} isActive={isActive} pathname={pathname} />
  )
}

/* Abre sozinho quando a pessoa entra numa tela de dentro; fechar continua com ela. */
function NavSubmenuList({
  menu,
  isActive,
  pathname,
}: {
  menu: NavigationMenu
  isActive: boolean
  pathname: string
}) {
  const { setOpenMobile } = useSidebar()
  const [open, setOpen] = useState(isActive)
  const [wasActive, setWasActive] = useState(isActive)
  if (isActive !== wasActive) {
    setWasActive(isActive)
    if (isActive) setOpen(true)
  }
  const Icon = menu.icon
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        render={<SidebarMenuButton isActive={isActive && !open} />}
      >
        <Icon />
        <span className="flex-1">{menu.title}</span>
        <ChevronRightIcon className="transition-transform group-aria-expanded/menu-button:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {menu.items.map(({ title, to }) => (
            <SidebarMenuSubItem key={title}>
              <SidebarMenuSubButton
                isActive={isInside(pathname, to)}
                render={<Link to={to} activeOptions={linkOptions} />}
                onClick={() => setOpenMobile(false)}
              >
                <span>{title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}

function NavSubmenuDropdown({
  menu,
  isActive,
}: {
  menu: NavigationMenu
  isActive: boolean
}) {
  const Icon = menu.icon
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<SidebarMenuButton tooltip={menu.title} isActive={isActive} />}
      >
        <Icon />
        <span>{menu.title}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="min-w-48"
        side="right"
        align="start"
        positionMethod="fixed"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>{menu.title}</DropdownMenuLabel>
          {menu.items.map(({ title, to }) => (
            <DropdownMenuItem
              key={title}
              render={<Link to={to} activeOptions={linkOptions} />}
            >
              {title}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
