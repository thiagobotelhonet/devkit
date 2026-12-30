import { useId } from "react"
import { Card, CardContent, CardHeader } from "@/shared/components/ui/card"
import { Skeleton } from "@/shared/components/ui/skeleton"

/* Seção de uma página de cadastro ou de detalhe: um cartão com título, sem
   número (FRM-14). O título dá nome à região para o leitor de tela. */
export function AppSection({
  icon: Icon,
  title,
  description,
  className,
  children,
}: {
  icon?: React.ComponentType<{ className?: string }>
  title: string
  description?: string
  className?: string
  children: React.ReactNode
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} data-slot="section">
      <Card className={className}>
        <CardHeader>
          <h2
            id={titleId}
            className="flex items-center gap-2 font-semibold text-lg"
          >
            {Icon && <Icon className="size-4.5 text-muted-foreground" />}
            {title}
          </h2>
          {description && (
            <p className="text-muted-foreground text-sm">{description}</p>
          )}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  )
}

/* O esqueleto da seção, no mesmo formato, enquanto o dado carrega (CMP-09). */
export function AppSectionSkeleton({
  hasDescription = false,
  children,
}: {
  hasDescription?: boolean
  children: React.ReactNode
}) {
  return (
    <Card aria-hidden="true">
      <CardHeader>
        <Skeleton className="h-6 w-48" />
        {hasDescription && <Skeleton className="h-4 w-64" />}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
