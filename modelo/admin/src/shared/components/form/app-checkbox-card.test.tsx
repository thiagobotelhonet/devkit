// @vitest-environment jsdom
// No happy-dom, o espaço não marca a caixa do Base UI.
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { AppCheckboxCard } from "./app-checkbox-card"

const vehicles = [
  { id: "truck", label: "Truck", description: "Até 14 t" },
  { id: "carreta", label: "Carreta", description: "Até 30 t" },
  { id: "bitrem", label: "Bitrem", description: "Até 40 t" },
]

function VehicleChoice({ disabled }: { disabled?: string }) {
  const [chosen, setChosen] = useState<string[]>([])

  return (
    <fieldset>
      <legend>Veículos aceitos</legend>
      {vehicles.map((vehicle) => (
        <AppCheckboxCard
          key={vehicle.id}
          id={`veiculo-${vehicle.id}`}
          label={vehicle.label}
          description={vehicle.description}
          disabled={vehicle.id === disabled}
          checked={chosen.includes(vehicle.id)}
          onCheckedChange={(checked) =>
            setChosen((current) =>
              checked
                ? [...current, vehicle.id]
                : current.filter((id) => id !== vehicle.id)
            )
          }
        />
      ))}
      <output>{chosen.join(",") || "nenhum"}</output>
    </fieldset>
  )
}

describe("AppCheckboxCard", () => {
  it("marca mais de um cartão, clicando no cartão", async () => {
    const user = userEvent.setup()
    render(<VehicleChoice />)

    await user.click(screen.getByText("Truck"))
    await user.click(screen.getByText("Bitrem"))

    expect(screen.getByRole("checkbox", { name: /Truck/ })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: /Carreta/ })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: /Bitrem/ })).toBeChecked()
    expect(screen.getByRole("status")).toHaveTextContent("truck,bitrem")
  })

  it("clicar de novo desmarca", async () => {
    const user = userEvent.setup()
    render(<VehicleChoice />)

    await user.click(screen.getByText("Carreta"))
    await user.click(screen.getByText("Carreta"))

    expect(screen.getByRole("status")).toHaveTextContent("nenhum")
  })

  it("marca pelo teclado, com espaço", async () => {
    const user = userEvent.setup()
    render(<VehicleChoice />)

    screen.getByRole("checkbox", { name: /Truck/ }).focus()
    await user.keyboard(" ")

    expect(screen.getByRole("status")).toHaveTextContent("truck")
  })

  it("cartão desligado não marca", async () => {
    const user = userEvent.setup()
    render(<VehicleChoice disabled="bitrem" />)

    await user.click(screen.getByText("Bitrem"))

    expect(screen.getByRole("checkbox", { name: /Bitrem/ })).not.toBeChecked()
    expect(screen.getByRole("status")).toHaveTextContent("nenhum")
  })
})
