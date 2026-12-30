import { Checkbox } from "@/shared/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/components/ui/field"
import { cn } from "@/shared/lib/utils"

/* Um sim ou não que vale ao salvar (FRM-22): a caixa, o título ao lado e uma
   descrição curta embaixo. O campo que só importa com a caixa marcada vem em
   `children` e aparece embaixo do título enquanto ela está marcada. */
export function AppCheckboxField({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  name,
  className,
  children,
}: {
  id: string
  label: string
  description?: React.ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  name?: string
  className?: string
  children?: React.ReactNode
}) {
  const descriptionId = description ? `${id}-descricao` : undefined
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <Field
        orientation="horizontal"
        className="items-start"
        data-disabled={disabled}
      >
        <Checkbox
          id={id}
          name={name}
          className="mt-0.5"
          checked={checked}
          disabled={disabled}
          onCheckedChange={(next) => onCheckedChange(next === true)}
          aria-describedby={descriptionId}
        />
        <FieldContent>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          {description && (
            <FieldDescription id={descriptionId}>
              {description}
            </FieldDescription>
          )}
        </FieldContent>
      </Field>
      {/* Alinhado com o título, para ler como parte da opção. */}
      {checked && children && <div className="pl-6">{children}</div>}
    </div>
  )
}
