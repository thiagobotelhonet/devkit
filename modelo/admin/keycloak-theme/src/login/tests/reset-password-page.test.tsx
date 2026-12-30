import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import { describe, expect, it } from "vitest"
import type { KcContext } from "../KcContext"
import KcPage from "../KcPage"
import { getKcContextMock } from "../login-dev-context"
import { fieldErrors } from "../login-dev-errors"
import { watchFormSubmits } from "./login.fixtures"

type ResetOverrides = DeepPartial<
  Extract<KcContext, { pageId: "login-reset-password.ftl" }>
>

const missingEmail = "Informe o e-mail."

async function renderReset(overrides: ResetOverrides = {}) {
  const user = userEvent.setup()
  render(
    <KcPage
      kcContext={getKcContextMock({
        pageId: "login-reset-password.ftl",
        overrides,
      })}
    />
  )
  await screen.findByRole("heading", { name: "Esqueceu a senha?" })
  return user
}

function emailField() {
  return screen.getByRole("textbox", { name: "E-mail" })
}

describe("Esqueceu a senha? (RN-AUT-12, RN-AUT-33)", () => {
  it("mostra a descrição, o e-mail e 'Enviar link', sem 'Criar conta'", async () => {
    await renderReset()

    expect(
      screen.getByText(
        "Enviaremos para o seu e-mail um link para criar uma senha nova."
      )
    ).toBeInTheDocument()
    expect(emailField()).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Enviar link" })
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Criar conta|Cadastre-se/)
    ).not.toBeInTheDocument()
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
  })

  it.each([
    ["em branco", ""],
    ["só com espaços", "   "],
  ])(
    "%s, o pedido não sai e o campo mostra 'Informe o e-mail.'",
    async (_, typed) => {
      const user = await renderReset()
      const submits = watchFormSubmits()

      if (typed !== "") {
        await user.type(emailField(), typed)
      }
      await user.click(screen.getByRole("button", { name: "Enviar link" }))

      expect(submits.length).toBeGreaterThan(0)
      expect(submits.every((submit) => submit.wasPrevented)).toBe(true)
      expect(emailField()).toHaveAttribute("aria-invalid", "true")
      expect(emailField()).toHaveAccessibleDescription(missingEmail)
    }
  )

  it("a mensagem sai quando o e-mail é preenchido (FRM-11)", async () => {
    const user = await renderReset()
    await user.click(screen.getByRole("button", { name: "Enviar link" }))

    await user.type(emailField(), "r")

    expect(screen.queryByText(missingEmail)).not.toBeInTheDocument()
  })

  it("envia o e-mail sem os espaços das pontas", async () => {
    const user = await renderReset()
    const submits = watchFormSubmits()

    await user.type(emailField(), "  rita.souza@exemplo.com.br  ")
    await user.click(screen.getByRole("button", { name: "Enviar link" }))

    const submit = submits.at(-1)
    expect(submit?.wasPrevented).toBe(false)
    expect(submit?.data.getAll("username")).toEqual([
      "rita.souza@exemplo.com.br",
    ])
  })

  it("o erro que o Keycloak devolve no e-mail fica no campo", async () => {
    await renderReset({
      messagesPerField: fieldErrors({ username: missingEmail }),
    })

    expect(emailField()).toHaveAccessibleDescription(missingEmail)
  })

  it("oferece a volta para a tela de acesso", async () => {
    await renderReset({ url: { loginUrl: "https://identity.test/login" } })

    expect(
      screen.getByRole("button", { name: "Voltar para a tela de acesso" })
    ).toHaveAttribute("href", "https://identity.test/login")
  })
})
