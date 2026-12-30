import { CalendarIcon } from "lucide-react"
import { useState } from "react"
import { ptBR } from "react-day-picker/locale/pt-BR"
import { Calendar } from "@/shared/components/ui/calendar"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/shared/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover"
import { formatDay, toDayValue } from "@/shared/lib/format"

/* Guarda os dígitos digitados e os arruma como dd/mm/aaaa. */
function maskDay(text: string) {
  const digits = text.replace(/\D/g, "").slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)]
    .filter(Boolean)
    .join("/")
}

/* Um dd/mm/aaaa completo que é um dia de verdade, como yyyy-mm-dd; senão, "". */
function toValue(text: string) {
  const parts = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!parts) return ""
  const [, day, month, year] = parts
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  return date.getDate() === Number(day) && date.getMonth() === Number(month) - 1
    ? toDayValue(date)
    : ""
}

function showDay(value: string) {
  return value ? formatDay(value, "") : ""
}

/* Dia como o calendário recebe, sem passar por fuso. */
function toDate(value: string) {
  if (!value) return undefined
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year, month - 1, day)
}

/* Campo de data dos formulários: o dia é digitado (a máscara arruma
   dd/mm/aaaa) ou escolhido no calendário do botão dentro do campo. O valor que
   entra e sai é yyyy-mm-dd, o mesmo de um `<input type="date">`, e "" enquanto
   o dia digitado está incompleto ou não existe. */
export function AppDatePicker({
  id,
  name,
  value,
  onChange,
  onBlur,
  disabled = false,
  required,
  placeholder = "dd/mm/aaaa",
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
}: {
  id?: string
  name?: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  disabled?: boolean
  required?: boolean
  placeholder?: string
  "aria-invalid"?: boolean
  /* Para o campo cujo rótulo visível nomeia outro, como "até". */
  "aria-label"?: string
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(() => showDay(value))
  const [shownValue, setShownValue] = useState(value)

  /* Um valor posto de fora (outro campo, um reset) troca o que foi digitado. */
  if (value !== shownValue) {
    setShownValue(value)
    if (value !== toValue(text)) setText(showDay(value))
  }

  const selected = toDate(value)

  return (
    <InputGroup>
      <InputGroupInput
        id={id}
        name={name}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        disabled={disabled}
        required={required}
        aria-invalid={ariaInvalid}
        aria-label={ariaLabel}
        onChange={(event) => {
          const next = maskDay(event.target.value)
          setText(next)
          onChange(toValue(next))
        }}
        onBlur={() => {
          /* Meia data deixada para trás pareceria preenchida com o valor
             vazio; ao sair do campo, ele mostra o que de fato ficou. */
          if (!toValue(text)) setText(showDay(value))
          onBlur?.()
        }}
      />
      <InputGroupAddon align="inline-end">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                aria-label="Abrir calendário"
                title="Abrir calendário"
                disabled={disabled}
              />
            }
          >
            <CalendarIcon />
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            <Calendar
              mode="single"
              locale={ptBR}
              selected={selected}
              defaultMonth={selected}
              onSelect={(date) => {
                const next = date ? toDayValue(date) : ""
                setText(showDay(next))
                onChange(next)
                setOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>
      </InputGroupAddon>
    </InputGroup>
  )
}
