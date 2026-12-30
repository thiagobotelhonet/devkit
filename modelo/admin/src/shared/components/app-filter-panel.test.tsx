import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { AppFilterPanel } from "./app-filter-panel"

function renderPanel(activeCount: number) {
  const onClear = vi.fn()
  render(
    <AppFilterPanel activeCount={activeCount} onClear={onClear}>
      <p>Situação</p>
    </AppFilterPanel>
  )
  return { onClear, user: userEvent.setup() }
}

it.each([
  [0, "Filtros"],
  [1, "Filtros, 1 ligado"],
  [2, "Filtros, 2 ligados"],
])("o botão diz quantos filtros estão ligados (%i)", (count, name) => {
  renderPanel(count)

  expect(screen.getByRole("button")).toHaveAccessibleName(name)
})

it("abre os campos, e limpar fecha e devolve o foco ao botão", async () => {
  const { onClear, user } = renderPanel(1)
  const trigger = screen.getByRole("button")
  expect(screen.queryByText("Situação")).not.toBeInTheDocument()

  await user.click(trigger)
  expect(await screen.findByText("Situação")).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Limpar filtros" }))

  expect(onClear).toHaveBeenCalledTimes(1)
  await waitFor(() =>
    expect(screen.queryByText("Situação")).not.toBeInTheDocument()
  )
  expect(trigger).toHaveFocus()
})

it("sem filtro ligado, não há o que limpar", async () => {
  const { user } = renderPanel(0)

  await user.click(screen.getByRole("button"))

  expect(
    await screen.findByRole("button", { name: "Limpar filtros" })
  ).toBeDisabled()
})
