import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import { describe, expect, it } from "vitest"
import type { KcContext } from "../KcContext"
import KcPage from "../KcPage"
import { getKcContextMock } from "../login-dev-context"
import { fieldErrors } from "../login-dev-errors"
import { watchFormSubmits } from "./login.fixtures"

type PageOverrides<PageId extends KcContext["pageId"]> = DeepPartial<
  Extract<KcContext, { pageId: PageId }>
>

const invalidCode =
  "Código inválido. Use o próximo código que o aplicativo mostrar."
const tooManyAttempts =
  "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo."
const englishTexts = /Sign in|One-time code|Mobile Authenticator Setup|Submit/

function noLanguageNorRememberDevice() {
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
  expect(screen.queryByText(/English|Português/)).not.toBeInTheDocument()
  expect(screen.queryByText(/[Ll]embrar/)).not.toBeInTheDocument()
}

async function renderOtp(overrides: PageOverrides<"login-otp.ftl"> = {}) {
  render(
    <KcPage
      kcContext={getKcContextMock({ pageId: "login-otp.ftl", overrides })}
    />
  )
  // As traduções do Keycloak em pt-BR chegam depois da primeira pintura.
  return screen.findByRole("textbox", { name: "Código de uso único" })
}

async function renderConfigTotp(
  overrides: PageOverrides<"login-config-totp.ftl"> = {}
) {
  render(
    <KcPage
      kcContext={getKcContextMock({
        pageId: "login-config-totp.ftl",
        overrides,
      })}
    />
  )
  return screen.findByRole("textbox", { name: "Código autenticador" })
}

describe("página do código (RN-AUT-09)", () => {
  it("pede o código em pt-BR, sem idioma nem lembrar o dispositivo", async () => {
    const code = await renderOtp()

    expect(screen.getByRole("heading", { name: "Entrar" })).toBeInTheDocument()
    expect(code).toHaveAttribute("name", "otp")
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument()
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(englishTexts)
    noLanguageNorRememberDevice()
  })

  it("o código errado fica no campo, sem 'Voltar para o Devkit Produto'", async () => {
    const code = await renderOtp({
      messagesPerField: fieldErrors({ totp: invalidCode }),
    })

    expect(code).toHaveAttribute("aria-invalid", "true")
    expect(code).toHaveAccessibleDescription(invalidCode)
    expect(
      screen.queryByRole("button", { name: "Voltar para o Devkit Produto" })
    ).not.toBeInTheDocument()
  })

  it("o bloqueio mostra o aviso e 'Voltar para o Devkit Produto' (RN-AUT-08)", async () => {
    const code = await renderOtp({
      messagesPerField: fieldErrors({ totp: tooManyAttempts }),
    })

    expect(code).toHaveAccessibleDescription(tooManyAttempts)
    expect(
      screen.getByRole("button", { name: "Voltar para o Devkit Produto" })
    ).toHaveAttribute("href", "https://devkit-produto.example.test")
  })
})

describe("cadastro do código (RN-AUT-09, RN-AUT-35)", () => {
  it("cadastra o aplicativo em pt-BR, sem idioma nem lembrar o dispositivo", async () => {
    const code = await renderConfigTotp()

    expect(
      screen.getByRole("heading", {
        name: "Configuração do autenticador móvel",
      })
    ).toBeInTheDocument()
    expect(code).toHaveAttribute("name", "totp")
    expect(
      screen.getByRole("img", {
        name: "Código em imagem para ler no aplicativo autenticador",
      })
    ).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(englishTexts)
    noLanguageNorRememberDevice()
  })

  it("envia o código, o segredo e a escolha de sair dos outros dispositivos", async () => {
    const user = userEvent.setup()
    const code = await renderConfigTotp({ totp: { totpSecret: "SEGREDO" } })

    await user.type(code, "123456")
    await user.click(
      screen.getByRole("checkbox", { name: "Sair dos outros dispositivos" })
    )

    const data = new FormData(
      (code as HTMLInputElement).form as HTMLFormElement
    )
    expect(data.get("totp")).toBe("123456")
    expect(data.get("totpSecret")).toBe("SEGREDO")
    expect(data.get("logout-sessions")).toBe("on")
  })

  it("'Cancelar' do cadastro envia uma vez só, com o botão habilitado", async () => {
    const user = userEvent.setup()
    await renderConfigTotp({ isAppInitiatedAction: true })
    const submits = watchFormSubmits()

    await user.click(screen.getByRole("button", { name: "Cancelar" }))
    await user.click(screen.getByRole("button", { name: "Cancelar" }))

    // Um envio só: o segundo envio é barrado, e o "Cancelar" fica habilitado
    // para o cancel-aia ir no envio.
    const sent = submits.filter((submit) => !submit.wasPrevented)
    expect(sent).toHaveLength(1)
    expect(sent[0]?.data.get("cancel-aia")).toBe("true")
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled()
  })

  it("o código errado fica no campo", async () => {
    const code = await renderConfigTotp({
      messagesPerField: fieldErrors({ totp: invalidCode }),
    })

    expect(code).toHaveAttribute("aria-invalid", "true")
    expect(code).toHaveAccessibleDescription(
      expect.stringContaining(invalidCode)
    )
  })
})
