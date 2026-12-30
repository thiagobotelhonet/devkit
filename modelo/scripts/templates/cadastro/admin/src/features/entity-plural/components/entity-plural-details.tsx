import { AppActiveBadge } from "@/shared/components/app-active-badge"
import { AppDetailList } from "@/shared/components/app-detail-list"
import {
  AppSection,
  AppSectionSkeleton,
} from "@/shared/components/app-section"
import { Skeleton } from "@/shared/components/ui/skeleton"
import { formatDateTime } from "@/shared/lib/format"
import type { EntityName } from "../types/entity-plural.schemas"

/* Os mesmos campos do formulário, na mesma ordem (DET-01). */
export function EntityPluralDetails({ item }: { item: EntityName }) {
  return (
    <AppSection title="Dados d{{o}} {{singular}}">
      <AppDetailList
        items={[
          { label: "Nome", value: item.name },
          {
            label: "Situação",
            value: <AppActiveBadge active={item.isActive}{{feminino}} />,
          },
          { label: "Criad{{o}} em", value: formatDateTime(item.createdAt) },
          {
            label: "Última alteração",
            value: item.updatedAt && formatDateTime(item.updatedAt),
          },
        ]}
      />
    </AppSection>
  )
}

export function EntityPluralDetailsSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Carregando…</span>
      <AppSectionSkeleton>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-5 w-40" />
        </div>
      </AppSectionSkeleton>
    </div>
  )
}
