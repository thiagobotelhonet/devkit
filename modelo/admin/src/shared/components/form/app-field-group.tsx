import {
  FieldDescription,
  FieldLegend,
  FieldSet,
} from "@/shared/components/ui/field"
import { cn } from "@/shared/lib/utils"

/* Grupo de campos com título, dentro de um formulário: o `fieldset` com a
   legenda que o leitor de tela anuncia ao entrar num dos campos (FRM-14). */
export function AppFieldGroup({
  title,
  description,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof FieldSet>, "title"> & {
  title: string
  description?: React.ReactNode
}) {
  return (
    <FieldSet className={cn("gap-3", className)} {...props}>
      <FieldLegend
        variant="label"
        className={cn(
          "text-foreground/85 data-[variant=label]:font-semibold",
          description ? "mb-1.5" : "mb-3"
        )}
      >
        {title}
      </FieldLegend>
      {description && (
        <FieldDescription className="mb-0! nth-last-2:mt-0">
          {description}
        </FieldDescription>
      )}
      {children}
    </FieldSet>
  )
}
