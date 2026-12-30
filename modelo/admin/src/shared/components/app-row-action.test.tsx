import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { BanIcon } from "lucide-react"
import { expect, it, vi } from "vitest"
import { AppRowAction } from "@/shared/components/app-row-action"
import { TooltipProvider } from "@/shared/components/ui/tooltip"

function renderAction(disabledReason?: string) {
  const onClick = vi.fn()
  render(
    <TooltipProvider>
      <AppRowAction
        label="Arquivar"
        itemName="Item 1"
        icon={BanIcon}
        disabledReason={disabledReason}
        onClick={onClick}
      />
    </TooltipProvider>
  )
  return {
    onClick,
    button: screen.getByRole("button"),
    user: userEvent.setup(),
  }
}

it("a ação ligada diz o que faz e em qual item, e age no clique", async () => {
  const { onClick, button, user } = renderAction()

  expect(button).toHaveAccessibleName("Arquivar: Item 1")
  await user.click(button)

  expect(onClick).toHaveBeenCalledTimes(1)
})

it.each(["O prazo já passou.", "O prazo já passou"])(
  "a ação desligada diz o motivo com um ponto só (%s)",
  async (reason) => {
    const { onClick, button, user } = renderAction(reason)

    expect(button).toHaveAttribute("aria-disabled", "true")
    expect(button).toHaveAccessibleName("Arquivar: Item 1. O prazo já passou.")
    await user.click(button)

    expect(await screen.findByText(reason)).toBeInTheDocument()
    expect(onClick).not.toHaveBeenCalled()
  }
)

/* Depois do toque, o navegador do celular avisa que "o mouse saiu", e isso fechava o motivo antes de dar tempo de ler. */
it("no toque, o motivo fica até a pessoa tocar em outro lugar", async () => {
  const { button, user } = renderAction("O prazo já passou.")

  await user.pointer({ keys: "[TouchA]", target: button })
  fireEvent.mouseLeave(button)
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(screen.getByText("O prazo já passou.")).toBeInTheDocument()

  await user.pointer({ keys: "[TouchA]", target: document.body })
  await waitFor(() =>
    expect(screen.queryByText("O prazo já passou.")).not.toBeInTheDocument()
  )
})

it("com o mouse, o motivo fica no clique e some quando o mouse sai", async () => {
  const { button, user } = renderAction("O prazo já passou.")

  await user.click(button)
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(screen.getByText("O prazo já passou.")).toBeInTheDocument()

  await user.unhover(button)
  await waitFor(() =>
    expect(screen.queryByText("O prazo já passou.")).not.toBeInTheDocument()
  )
})
