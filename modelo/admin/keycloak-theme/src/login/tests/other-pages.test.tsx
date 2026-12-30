import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it } from "vitest"
import type { KcContext } from "../KcContext"
import KcPage from "../KcPage"
import { getDevKcContext } from "../login-dev-context"
import { watchFormSubmits } from "./login.fixtures"

// Páginas que não aparecem nos caminhos das regras do login, mas podem
// aparecer em produção: visual do Devkit Produto e texto em pt-BR
// (RN-AUT-03). Cada uma abre como o cenário padrão do `dev:login`.
const englishTexts =
  /Sign in|Email verification|Update Account Information|Logging out|Do you want to log out|Select login method|Submit/

function devContext(screenName: string): KcContext {
  return getDevKcContext(new URLSearchParams({ tela: screenName }))
}

it.each([
  ["verificar-e-mail", "Verificação de endereço de e-mail"],
  ["perfil", "Atualizar Informações da Conta"],
  ["confirmar-saida", "Saindo"],
  ["escolher-metodo", "Escolha como entrar"],
])(
  "%s abre em pt-BR, no layout do Devkit Produto, sem seletor de idioma",
  async (screenName, title) => {
    render(<KcPage kcContext={devContext(screenName)} />)

    expect(
      await screen.findByRole("heading", { name: title })
    ).toBeInTheDocument()
    const panel = screen.getByRole("complementary")
    expect(
      within(screen.getByRole("main")).getByText("Devkit Produto")
    ).toBeInTheDocument()
    expect(within(panel).getByText("Acesso seguro")).toBeInTheDocument()
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    expect(screen.queryByText(/English|Português/)).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(englishTexts)
  }
)

it("perfil pedido pelo Devkit Produto: 'Cancelar' envia uma vez só, sem anunciar que está enviando", async () => {
  const user = userEvent.setup()
  render(
    <KcPage
      kcContext={getDevKcContext(
        new URLSearchParams({ tela: "perfil", situacao: "acao-do-app" })
      )}
    />
  )
  const cancel = await screen.findByRole("button", { name: "Cancelar" })
  const submits = watchFormSubmits()

  await user.click(cancel)
  await user.click(cancel)

  const sent = submits.filter((submit) => !submit.wasPrevented)
  expect(sent).toHaveLength(1)
  expect(sent[0]?.data.get("cancel-aia")).toBe("true")
  expect(screen.queryByText(/Enviando…|Salvando…/)).not.toBeInTheDocument()
})
