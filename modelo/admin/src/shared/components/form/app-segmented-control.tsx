import { Label } from "@/shared/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/shared/components/ui/radio-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip"
import { cn } from "@/shared/lib/utils"

type SegmentedOption<Value extends string> = {
  value: Value
  label: string
  /* Aparece num balão sobre o botão e é lido pelo leitor de tela. */
  description?: string
  disabled?: boolean
}

/* Escolha única entre poucas opções curtas (FRM-21), numa fileira de botões
   unidos; o escolhido fica na cor primária. Por baixo é um grupo de rádio
   escondido: as setas mudam a escolha, o anel de foco aparece no botão e o
   leitor de tela anuncia um botão de opção. */
export function AppSegmentedControl<Value extends string>({
  id,
  options,
  value,
  onValueChange,
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof RadioGroup>,
  "id" | "value" | "onValueChange" | "children"
> & {
  id: string
  options: readonly SegmentedOption<Value>[]
  value: Value
  onValueChange: (value: Value) => void
}) {
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => onValueChange(next as Value)}
      /* O max-w-fit evita que o Field vertical estique o controle; a caixa tem
         a altura de um campo, para alinhar com os que ficam ao lado. */
      className={cn(
        "flex max-w-fit gap-0.5 rounded-lg border border-input bg-background p-0.5 shadow-xs aria-invalid:border-destructive",
        className
      )}
      {...props}
    >
      {options.map((option) => (
        <Segment
          key={option.value}
          id={`${id}-${option.value.toLowerCase()}`}
          option={option}
        />
      ))}
    </RadioGroup>
  )
}

function Segment<Value extends string>({
  id,
  option,
}: {
  id: string
  option: SegmentedOption<Value>
}) {
  const descriptionId = option.description ? `${id}-descricao` : undefined
  const segment = (
    <Label
      htmlFor={id}
      className={cn(
        "flex h-8 min-w-24 cursor-pointer items-center justify-center whitespace-nowrap rounded-md px-4 font-medium text-sm transition-colors",
        "not-has-data-checked:hover:bg-muted has-data-checked:bg-primary has-data-checked:text-primary-foreground",
        "has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-focus-visible:ring-inset",
        "has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50"
      )}
    >
      {/* O rádio e o input escondido do Base UI ficam fora do desenho: o botão
          é o controle. */}
      <span className="sr-only">
        <RadioGroupItem
          id={id}
          value={option.value}
          disabled={option.disabled}
          aria-describedby={descriptionId}
        />
      </span>
      {option.label}
    </Label>
  )
  if (!option.description) return segment
  /* A descrição fica fora do rótulo, ou entraria no nome do rádio. */
  return (
    <>
      <Tooltip>
        <TooltipTrigger render={segment} />
        <TooltipContent>{option.description}</TooltipContent>
      </Tooltip>
      <span id={descriptionId} className="sr-only">
        {option.description}
      </span>
    </>
  )
}
