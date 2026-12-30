import { useMatches } from "@tanstack/react-router"
import { appConfig, isDemo } from "@/config/app"
import { Badge } from "@/shared/components/ui/badge"
import { Separator } from "@/shared/components/ui/separator"
import { SidebarTrigger } from "@/shared/components/ui/sidebar"

export function SiteHeader() {
  const title = useMatches({
    select: (matches) =>
      [...matches].reverse().find((match) => match.staticData.title)?.staticData
        .title,
  })
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" aria-label="Abrir ou fechar o menu" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 data-vertical:self-auto"
        />
        <h1 className="truncate font-medium text-base">
          {title ?? appConfig.name}
        </h1>
        {isDemo && (
          <Badge variant="outline" className="ml-auto">
            Demonstração
          </Badge>
        )}
      </div>
    </header>
  )
}
