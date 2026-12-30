import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { AppSegmentedControl } from "./app-segmented-control"

const personTypes = [
  { value: "PF", label: "PF", description: "Identificada pelo CPF" },
  {
    value: "PJ",
    label: "PJ",
    description: "Identificada pelo CNPJ",
  },
] as const

function PersonTypeChoice({
  disabled,
  options = personTypes,
}: {
  disabled?: boolean
  options?: readonly {
    value: "PF" | "PJ"
    label: string
    description?: string
    disabled?: boolean
  }[]
}) {
  const [value, setValue] = useState<"PF" | "PJ">("PF")

  return (
    <>
      <AppSegmentedControl
        id="tipo-de-pessoa"
        aria-label="Tipo de pessoa"
        options={options}
        value={value}
        onValueChange={setValue}
        disabled={disabled}
      />
      <output>{value}</output>
    </>
  )
}

describe("AppSegmentedControl", () => {
  it("escolhe uma opção só, clicando no botão", async () => {
    const user = userEvent.setup()
    render(<PersonTypeChoice />)

    await user.click(screen.getByText("PJ"))

    expect(screen.getByRole("radio", { name: "PJ" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "PF" })).not.toBeChecked()
    expect(screen.getByRole("status")).toHaveTextContent("PJ")
  })

  it("troca a escolha pelas setas do teclado", async () => {
    const user = userEvent.setup()
    render(<PersonTypeChoice />)

    screen.getByRole("radio", { name: "PF" }).focus()
    await user.keyboard("{ArrowRight}")

    expect(screen.getByRole("status")).toHaveTextContent("PJ")
  })

  it("desligado não troca a escolha", async () => {
    const user = userEvent.setup()
    render(<PersonTypeChoice disabled />)

    await user.click(screen.getByText("PJ"))

    expect(screen.getByRole("status")).toHaveTextContent("PF")
  })

  it("a descrição da opção aparece no tooltip e é lida pelo leitor de tela", async () => {
    const user = userEvent.setup()
    render(
      <TooltipProvider>
        <PersonTypeChoice />
      </TooltipProvider>
    )

    expect(
      screen.getByRole("radio", { name: "PJ" })
    ).toHaveAccessibleDescription("Identificada pelo CNPJ")
    // Antes do passar do mouse, só a cópia escondida que o leitor de tela lê.
    expect(screen.getAllByText("Identificada pelo CNPJ")).toHaveLength(1)

    await user.hover(screen.getByText("PJ"))

    expect(await screen.findAllByText("Identificada pelo CNPJ")).toHaveLength(2)
  })

  it("opção desligada não é escolhida, e as outras continuam", async () => {
    const user = userEvent.setup()
    render(
      <PersonTypeChoice
        options={[
          { value: "PF", label: "PF" },
          { value: "PJ", label: "PJ", disabled: true },
        ]}
      />
    )

    await user.click(screen.getByText("PJ"))

    expect(screen.getByRole("radio", { name: "PJ" })).toHaveAttribute(
      "aria-disabled",
      "true"
    )
    expect(screen.getByRole("status")).toHaveTextContent("PF")
  })
})
