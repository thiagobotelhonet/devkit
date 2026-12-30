import { Link, useLocation, useMatches } from "@tanstack/react-router"
import { appConfig, isDemo } from "@/config/app"
import {
  type NavigationGroup,
  navigation,
  navigationTrail,
} from "@/config/navigation"
import { Badge } from "@/shared/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/shared/components/ui/breadcrumb"
import { Separator } from "@/shared/components/ui/separator"
import { SidebarTrigger } from "@/shared/components/ui/sidebar"
import { pageTitle } from "@/shared/lib/page-title"

export function SiteHeader({
  groups = navigation,
}: {
  groups?: NavigationGroup[]
}) {
  const title = useMatches({ select: pageTitle })
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background md:rounded-t-xl">
      <div className="flex w-full min-w-0 items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" aria-label="Abrir ou fechar o menu" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 data-vertical:self-auto"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-medium text-base leading-tight">
            {title ?? appConfig.name}
          </h1>
          <PageTrail groups={groups} />
        </div>
        {isDemo && <Badge variant="outline">Demonstração</Badge>}
      </div>
    </header>
  )
}

/* O caminho até a tela: grupo e item do menu e, dentro do item, o `crumb` da rota. Fora do menu, não aparece. */
function PageTrail({ groups }: { groups: NavigationGroup[] }) {
  const { pathname } = useLocation()
  const crumb = useMatches({
    select: (matches) => matches.at(-1)?.staticData.crumb,
  })
  const trail = navigationTrail(pathname, groups)
  if (!trail) return null
  const { above, link } = trail
  const isLinkPage = pathname === link.to
  return (
    <Breadcrumb>
      <BreadcrumbList className="flex-nowrap text-xs">
        {above.map((step) => (
          <TrailStep key={step}>{step}</TrailStep>
        ))}
        {/* O BreadcrumbPage do shadcn se anuncia como link; a página atual não leva a lugar nenhum. */}
        {isLinkPage ? (
          <BreadcrumbItem aria-current="page" className="min-w-0">
            <span className="truncate">{link.title}</span>
          </BreadcrumbItem>
        ) : (
          <>
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbLink
                className="truncate"
                render={<Link to={link.to} />}
              >
                {link.title}
              </BreadcrumbLink>
            </BreadcrumbItem>
            {crumb && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem aria-current="page" className="shrink-0">
                  {crumb}
                </BreadcrumbItem>
              </>
            )}
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

function TrailStep({ children }: { children: string }) {
  return (
    <>
      <BreadcrumbItem className="min-w-0">
        <span className="truncate">{children}</span>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
    </>
  )
}
