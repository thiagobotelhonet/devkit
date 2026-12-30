import { useState } from "react"
import { appConfig } from "@/config/app"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/shared/components/ui/input-group"
import { formatDecimal, parseDecimal } from "@/shared/lib/decimal"
import { cn } from "@/shared/lib/utils"

const moneyDigits = 2

const currencySymbol = new Intl.NumberFormat(appConfig.locale, {
  style: "currency",
  currency: appConfig.currency,
})
  .formatToParts(0)
  .find((part) => part.type === "currency")?.value

const textOf = (value: number | null) =>
  value === null || Number.isNaN(value) ? "" : formatDecimal(value, moneyDigits)

/* Campo de dinheiro: a pessoa digita como quiser, e ao sair o valor aparece como 1.234,50 (FMT-02). Texto que não é
   valor, ou com mais de duas casas, chega como NaN, para o esquema recusar em vez de o campo apagar o que foi digitado. */
export function AppMoneyInput({
  value,
  onValueChange,
  onBlur,
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "value" | "defaultValue" | "onChange" | "type"
> & {
  value: number | null
  onValueChange: (value: number | null) => void
}) {
  const [text, setText] = useState(() => textOf(value))
  const [reported, setReported] = useState(value)
  /* Valor trocado por fora, como ao recarregar o formulário: o texto acompanha. */
  if (!Object.is(value, reported)) {
    setReported(value)
    setText(textOf(value))
  }

  function change(next: string) {
    const parsed = parseDecimal(next, moneyDigits)
    const nextValue = parsed === undefined ? Number.NaN : parsed
    setText(next)
    setReported(nextValue)
    onValueChange(nextValue)
  }

  return (
    <InputGroup className={cn("max-w-48", className)}>
      <InputGroupAddon>{currencySymbol}</InputGroupAddon>
      <InputGroupInput
        inputMode="decimal"
        autoComplete="off"
        {...props}
        value={text}
        onChange={(event) => change(event.target.value)}
        onBlur={(event) => {
          if (reported !== null && !Number.isNaN(reported))
            setText(textOf(reported))
          onBlur?.(event)
        }}
      />
    </InputGroup>
  )
}
