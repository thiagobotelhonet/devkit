import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it, vi } from "vitest"
import { AppMoneyInput } from "./app-money-input"

function Field({
  initial,
  onValueChange,
}: {
  initial: number | null
  onValueChange: (value: number | null) => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <AppMoneyInput
        aria-label="Valor"
        value={value}
        onValueChange={(next) => {
          onValueChange(next)
          setValue(next)
        }}
      />
      <button type="button" onClick={() => setValue(99.9)}>
        Recarregar
      </button>
    </>
  )
}

function renderField(initial: number | null = null) {
  const onValueChange = vi.fn()
  render(<Field initial={initial} onValueChange={onValueChange} />)
  return {
    onValueChange,
    field: screen.getByRole("textbox", { name: "Valor" }),
    user: userEvent.setup(),
  }
}

it("entrega o número enquanto a pessoa digita e formata ao sair", async () => {
  const { field, onValueChange, user } = renderField()

  await user.type(field, "1234,5")
  expect(field).toHaveValue("1234,5")
  expect(onValueChange).toHaveBeenLastCalledWith(1234.5)

  await user.tab()
  expect(field).toHaveValue("1.234,50")
})

it("texto que não é valor continua no campo e chega como NaN", async () => {
  const { field, onValueChange, user } = renderField()

  await user.type(field, "dez")
  await user.tab()

  expect(field).toHaveValue("dez")
  expect(onValueChange).toHaveBeenLastCalledWith(Number.NaN)
})

it("esvaziar entrega nulo, e valor trocado por fora aparece formatado", async () => {
  const { field, onValueChange, user } = renderField(10)
  expect(field).toHaveValue("10,00")

  await user.clear(field)
  expect(onValueChange).toHaveBeenLastCalledWith(null)

  await user.click(screen.getByRole("button", { name: "Recarregar" }))
  expect(field).toHaveValue("99,90")
})
