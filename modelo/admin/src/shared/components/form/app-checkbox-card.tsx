import { CheckIcon } from "lucide-react"
import { Checkbox } from "@/shared/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@/shared/components/ui/field"
import { cn } from "@/shared/lib/utils"

/* Uma opção de múltipla escolha desenhada como cartão (FRM-20): o cartão é o
   controle e fica na cor primária quando marcado. O quadrado no canto, vazio ou
   marcado, diz que mais de um cartão pode ser escolhido. A caixa continua
   embaixo, escondida, para o teclado (espaço), o anel de foco e o leitor de
   tela funcionarem. */
export function AppCheckboxCard({
  id,
  label,
  description,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Checkbox>, "id" | "children"> & {
  id: string
  label: string
  description?: string
}) {
  return (
    <FieldLabel
      htmlFor={id}
      className={cn(
        "relative cursor-pointer bg-background",
        "has-data-checked:border-primary has-data-checked:bg-primary has-data-checked:text-primary-foreground has-data-checked:hover:bg-primary! dark:has-data-checked:border-primary dark:has-data-checked:bg-primary",
        "not-has-data-checked:not-has-data-disabled:hover:border-primary not-has-data-checked:hover:bg-background!",
        "has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
        className
      )}
    >
      <Field className="pr-8">
        {/* A caixa e o input escondido que o Base UI põe ao lado ficam fora do
            desenho: o cartão é o controle. */}
        <span className="sr-only">
          <Checkbox id={id} {...props} />
        </span>
        <FieldContent>
          <FieldTitle>{label}</FieldTitle>
          {description && (
            <FieldDescription className="group-has-data-checked/field-label:text-primary-foreground/80">
              {description}
            </FieldDescription>
          )}
        </FieldContent>
      </Field>
      <span
        aria-hidden="true"
        className="absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-sm border border-input bg-background text-transparent transition-colors group-has-data-checked/field-label:border-primary-foreground group-has-data-checked/field-label:bg-primary-foreground group-has-data-checked/field-label:text-primary"
      >
        <CheckIcon className="size-3.5" />
      </span>
    </FieldLabel>
  )
}
