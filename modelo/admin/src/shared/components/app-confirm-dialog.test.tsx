import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { type AppConfirmation, AppConfirmDialog } from "./app-confirm-dialog"

const confirmation: AppConfirmation = {
  title: "Registrar o desligamento de Ana Souza da Eucatex S.A.?",
  description: "O acesso à Eucatex S.A. termina agora.",
  confirmLabel: "Registrar desligamento",
  destructive: true,
  onConfirm: vi.fn(),
}

describe("AppConfirmDialog", () => {
  it("troca os textos quando abre outra confirmação", () => {
    const { rerender } = render(
      <AppConfirmDialog confirmation={confirmation} onClose={vi.fn()} />
    )
    rerender(
      <AppConfirmDialog
        confirmation={{ ...confirmation, title: "Cancelar o convite de Ana?" }}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Cancelar o convite de Ana?"
    )
  })
})
