import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { AppHelpTip } from "@/shared/components/form/app-help-tip"
import { TooltipProvider } from "@/shared/components/ui/tooltip"

const text = "O e-mail não muda depois do vínculo."

function renderTip(label?: string) {
  const user = userEvent.setup()
  render(
    <TooltipProvider>
      <AppHelpTip text={text} label={label} />
    </TooltipProvider>
  )
  return { user }
}

// FRM-25: a ajuda que não cabe no campo vai num ícone com balão; o texto é o
// nome acessível do botão.
describe("AppHelpTip", () => {
  it("é um botão cujo nome acessível é o rótulo e o texto da ajuda", () => {
    renderTip("E-mail")

    const button = screen.getByRole("button", { name: `E-mail: ${text}` })
    expect(button).toHaveAttribute("type", "button")
    expect(screen.queryByText(text)).not.toBeInTheDocument()
  })

  it("sem rótulo, o nome acessível é só o texto", () => {
    renderTip()

    expect(screen.getByRole("button", { name: text })).toBeInTheDocument()
  })

  it("mostra o texto ao passar o mouse", async () => {
    const { user } = renderTip("E-mail")

    await user.hover(screen.getByRole("button", { name: `E-mail: ${text}` }))

    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it("mostra o texto ao receber o foco pelo teclado", async () => {
    const { user } = renderTip("E-mail")

    await user.tab()

    expect(
      screen.getByRole("button", { name: `E-mail: ${text}` })
    ).toHaveFocus()
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it("a classe extra soma com o tamanho e a cor padrão", () => {
    render(
      <TooltipProvider>
        <AppHelpTip text={text} className="ml-1" />
      </TooltipProvider>
    )

    expect(screen.getByRole("button", { name: text })).toHaveClass(
      "ml-1",
      "size-5",
      "text-muted-foreground"
    )
  })
})
