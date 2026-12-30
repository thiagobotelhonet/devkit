import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { AppDeleteDialog } from "./app-delete-dialog"

function dialogProps() {
  return {
    open: true,
    title: "Excluir Padaria Central?",
    description: "Sai da lista. Não dá para desfazer.",
    isPending: false,
    error: null as unknown,
    onConfirm: vi.fn(),
    onClose: vi.fn(),
  }
}

it("pergunta pelo nome e só age no botão Excluir", async () => {
  const user = userEvent.setup()
  const props = dialogProps()
  render(<AppDeleteDialog {...props} />)

  expect(
    screen.getByRole("alertdialog", { name: "Excluir Padaria Central?" })
  ).toHaveAccessibleDescription("Sai da lista. Não dá para desfazer.")
  await user.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(props.onClose).toHaveBeenCalledTimes(1)
  expect(props.onConfirm).not.toHaveBeenCalled()

  await user.click(screen.getByRole("button", { name: "Excluir" }))
  expect(props.onConfirm).toHaveBeenCalledTimes(1)
})

it("durante a gravação não fecha nem repete", async () => {
  const user = userEvent.setup()
  const props = dialogProps()
  render(<AppDeleteDialog {...props} isPending />)

  expect(screen.getByRole("button", { name: "Excluir" })).toBeDisabled()
  expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled()
  await user.keyboard("{Escape}")

  expect(props.onClose).not.toHaveBeenCalled()
})

it("a falha aparece na janela, que continua aberta", () => {
  render(<AppDeleteDialog {...dialogProps()} error={new Error("rede")} />)

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Não foi possível conectar ao servidor"
  )
  expect(screen.getByRole("button", { name: "Excluir" })).toBeEnabled()
})

it("ao fechar, os textos não trocam enquanto a janela some", async () => {
  const props = dialogProps()
  const { rerender } = render(<AppDeleteDialog {...props} />)

  rerender(<AppDeleteDialog {...props} open={false} title="Excluir ?" />)

  expect(screen.queryByText("Excluir ?")).not.toBeInTheDocument()
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  )
})
