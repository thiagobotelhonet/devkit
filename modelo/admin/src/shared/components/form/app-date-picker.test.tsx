import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { Label } from "@/shared/components/ui/label"
import { AppDatePicker } from "./app-date-picker"

function Deadline({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial)

  return (
    <>
      <Label htmlFor="prazo">Prazo</Label>
      <AppDatePicker id="prazo" value={value} onChange={setValue} />
      <output>{value || "vazio"}</output>
    </>
  )
}

describe("AppDatePicker", () => {
  it("anuncia a navegação do calendário em pt-BR", async () => {
    const user = userEvent.setup()
    render(<Deadline />)

    await user.click(screen.getByRole("button", { name: "Abrir calendário" }))

    expect(
      await screen.findByRole("button", { name: "Ir para o mês anterior" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Ir para o próximo mês" })
    ).toBeInTheDocument()
  })

  it("monta dd/mm/aaaa enquanto digita e entrega aaaa-mm-dd", async () => {
    const user = userEvent.setup()
    render(<Deadline />)
    const campo = screen.getByLabelText("Prazo")

    await user.type(campo, "1510")
    expect(campo).toHaveValue("15/10")
    expect(screen.getByRole("status")).toHaveTextContent("vazio")

    await user.type(campo, "2026")
    expect(campo).toHaveValue("15/10/2026")
    expect(screen.getByRole("status")).toHaveTextContent("2026-10-15")
  })

  it("dia que não existe não vale como data", async () => {
    const user = userEvent.setup()
    render(<Deadline />)

    await user.type(screen.getByLabelText("Prazo"), "31022026")

    expect(screen.getByRole("status")).toHaveTextContent("vazio")
  })

  it("data pela metade some ao sair do campo", async () => {
    const user = userEvent.setup()
    render(<Deadline initial="2026-10-15" />)
    const campo = screen.getByLabelText("Prazo")
    expect(campo).toHaveValue("15/10/2026")

    await user.clear(campo)
    await user.type(campo, "01")
    await user.tab()

    expect(campo).toHaveValue("")
    expect(screen.getByRole("status")).toHaveTextContent("vazio")
  })

  it("escolher o dia no calendário preenche o campo e fecha o calendário", async () => {
    const user = userEvent.setup()
    render(<Deadline initial="2026-10-15" />)

    await user.click(screen.getByRole("button", { name: "Abrir calendário" }))
    await user.click(
      await screen.findByRole("button", { name: /20 de outubro/ })
    )

    expect(screen.getByLabelText("Prazo")).toHaveValue("20/10/2026")
    expect(screen.getByRole("status")).toHaveTextContent("2026-10-20")
  })
})
