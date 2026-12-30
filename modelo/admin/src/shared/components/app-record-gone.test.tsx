import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { AppRecordGone } from "./app-record-gone"

it("diz o que aconteceu, anuncia para leitor de tela e oferece a saída", () => {
  render(
    <AppRecordGone
      title="Pedido não encontrado"
      description="Ele pode ter sido excluído."
    >
      <a href="/pedidos">Ver pedidos</a>
    </AppRecordGone>
  )

  expect(
    screen.getByRole("heading", { level: 2, name: "Pedido não encontrado" })
  ).toBeVisible()
  expect(screen.getByRole("status")).toHaveTextContent(
    "Ele pode ter sido excluído."
  )
  expect(screen.getByRole("link", { name: "Ver pedidos" })).toBeVisible()
})
