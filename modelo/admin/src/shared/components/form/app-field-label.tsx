import { FieldLabel } from "@/shared/components/ui/field"

/* O asterisco é enfeite e fica fora do leitor de tela: o campo anuncia a
   obrigatoriedade pelo `required` (FRM-08). */
export function AppFieldLabel({
  required = false,
  children,
  ...props
}: React.ComponentProps<typeof FieldLabel> & { required?: boolean }) {
  return (
    <FieldLabel {...props}>
      {children}
      {required && (
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      )}
    </FieldLabel>
  )
}
