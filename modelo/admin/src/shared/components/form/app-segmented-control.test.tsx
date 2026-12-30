import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { AppSegmentedControl } from "./app-segmented-control"

const freightTypes = [
  { value: "CIF", label: "CIF", description: "Transporte contratado por nós" },
  {
    value: "FOB",
    label: "FOB",
    description: "Transporte contratado pelo cliente",
  },
] as const

function FreightChoice({
  disabled,
  options = freightTypes,
}: {
  disabled?: boolean
  options?: readonly {
    value: "CIF" | "FOB"
    label: string
    description?: string
    disabled?: boolean
  }[]
}) {
  const [value, setValue] = useState<"CIF" | "FOB">("CIF")

  return (
    <>
      <AppSegmentedControl
        id="frete"
        aria-label="Modalidade de frete"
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
    render(<FreightChoice />)

    await user.click(screen.getByText("FOB"))

    expect(screen.getByRole("radio", { name: "FOB" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "CIF" })).not.toBeChecked()
    expect(screen.getByRole("status")).toHaveTextContent("FOB")
  })

  it("troca a escolha pelas setas do teclado", async () => {
    const user = userEvent.setup()
    render(<FreightChoice />)

    screen.getByRole("radio", { name: "CIF" }).focus()
    await user.keyboard("{ArrowRight}")

    expect(screen.getByRole("status")).toHaveTextContent("FOB")
  })

  it("desligado não troca a escolha", async () => {
    const user = userEvent.setup()
    render(<FreightChoice disabled />)

    await user.click(screen.getByText("FOB"))

    expect(screen.getByRole("status")).toHaveTextContent("CIF")
  })

  it("a descrição da opção aparece no tooltip e é lida pelo leitor de tela", async () => {
    const user = userEvent.setup()
    render(
      <TooltipProvider>
        <FreightChoice />
      </TooltipProvider>
    )

    expect(
      screen.getByRole("radio", { name: "FOB" })
    ).toHaveAccessibleDescription("Transporte contratado pelo cliente")
    // Antes do passar do mouse, só a cópia escondida que o leitor de tela lê.
    expect(
      screen.getAllByText("Transporte contratado pelo cliente")
    ).toHaveLength(1)

    await user.hover(screen.getByText("FOB"))

    expect(
      await screen.findAllByText("Transporte contratado pelo cliente")
    ).toHaveLength(2)
  })

  it("opção desligada não é escolhida, e as outras continuam", async () => {
    const user = userEvent.setup()
    render(
      <FreightChoice
        options={[
          { value: "CIF", label: "CIF" },
          { value: "FOB", label: "FOB", disabled: true },
        ]}
      />
    )

    await user.click(screen.getByText("FOB"))

    expect(screen.getByRole("radio", { name: "FOB" })).toHaveAttribute(
      "aria-disabled",
      "true"
    )
    expect(screen.getByRole("status")).toHaveTextContent("CIF")
  })
})
