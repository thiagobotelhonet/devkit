import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import { describe, expect, it } from "vitest"
import type { KcContext } from "../KcContext"
import KcPage from "../KcPage"
import { getKcContextMock } from "../login-dev-context"
import { fieldErrors } from "../login-dev-errors"
import { restorePageFromCache, watchFormSubmits } from "./login.fixtures"

type LoginOverrides = DeepPartial<Extract<KcContext, { pageId: "login.ftl" }>>

const email = "rita.souza@exemplo.com.br"
const restartUrl = "https://identity.test/login-actions/restart"
const resetUrl = "https://identity.test/login-actions/reset-credentials"
const appUrl = "https://devkit-produto.example.test"
const emailMessage = "Informe o seu e-mail, como nome@empresa.com.br."
const invalidCredentials = "E-mail ou senha inválidos."
const tooManyAttempts =
  "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo."

async function renderLogin(overrides: LoginOverrides = {}) {
  const kcContext = getKcContextMock({
    pageId: "login.ftl",
    overrides: {
      url: {
        loginRestartFlowUrl: restartUrl,
        loginResetCredentialsUrl: resetUrl,
      },
      ...overrides,
    },
  })
  const user = userEvent.setup()
  render(<KcPage kcContext={kcContext} />)
  await screen.findByRole("heading", { name: "Entrar no Devkit Produto" })
  return user
}

function emailField() {
  return screen.getByRole("textbox", { name: "E-mail" })
}

function passwordField() {
  return screen.getByLabelText(/^Senha/) as HTMLInputElement
}

async function continueWith(
  user: ReturnType<typeof userEvent.setup>,
  typed: string
) {
  if (typed !== "") {
    await user.type(emailField(), typed)
  }
  await user.click(screen.getByRole("button", { name: "Continuar" }))
}

describe("etapa do e-mail (RN-AUT-04, RN-AUT-33, RN-AUT-34)", () => {
  it("mostra só o e-mail, Continuar e a ajuda, mesmo com o realm oferecendo cadastro e lembrar de mim", async () => {
    await renderLogin({
      realm: { registrationAllowed: true, rememberMe: true },
    })

    expect(emailField()).toBeInTheDocument()
    expect(screen.getAllByRole("textbox")).toHaveLength(1)
    expect(
      screen.getAllByRole("button").map((button) => button.textContent)
    ).toEqual(["Continuar"])
    expect(screen.queryAllByRole("link")).toHaveLength(0)
    expect(
      screen.getByText(
        "Já usa o Devkit Produto e está sem acesso? Fale com quem administra o sistema."
      )
    ).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Senha/)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Criar conta|Cadastre-se/)
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Lembrar/)).not.toBeInTheDocument()
    expect(
      screen.queryByText("Sua empresa ainda não usa o Devkit Produto?")
    ).not.toBeInTheDocument()
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    expect(screen.queryByText(/English|Português/)).not.toBeInTheDocument()
  })

  it.each([
    ["vazio", ""],
    ["sem domínio", "rita.souza"],
  ])(
    "e-mail %s fica na etapa com a mensagem do e-mail, sem envio (RN-AUT-05)",
    async (_, typed) => {
      const user = await renderLogin()
      const submits = watchFormSubmits()

      await continueWith(user, typed)

      expect(emailField()).toHaveAttribute("aria-invalid", "true")
      expect(emailField()).toHaveAccessibleDescription(emailMessage)
      expect(screen.queryByLabelText(/^Senha/)).not.toBeInTheDocument()
      expect(submits.length).toBeGreaterThan(0)
      expect(submits.every((submit) => submit.wasPrevented)).toBe(true)
    }
  )

  it("a mensagem sai quando o e-mail fica válido (FRM-11)", async () => {
    const user = await renderLogin()
    await continueWith(user, "rita.souza")
    expect(screen.getByText(emailMessage)).toBeInTheDocument()

    await user.type(emailField(), "@exemplo.com.br")

    expect(screen.queryByText(emailMessage)).not.toBeInTheDocument()
    expect(emailField()).not.toHaveAttribute("aria-invalid", "true")
  })
})

describe("etapa da senha (RN-AUT-06)", () => {
  it("o e-mail válido abre a senha, sem envio, com o e-mail sem edição e sem os espaços", async () => {
    const user = await renderLogin({ realm: { registrationAllowed: true } })
    const submits = watchFormSubmits()

    await continueWith(user, `  ${email}  `)

    expect(submits.every((submit) => submit.wasPrevented)).toBe(true)
    expect(screen.getByText(email)).toBeInTheDocument()
    expect(
      screen.queryByRole("textbox", { name: "E-mail" })
    ).not.toBeInTheDocument()
    expect(passwordField()).toHaveFocus()
    const form = passwordField().form as HTMLFormElement
    expect(new FormData(form).get("username")).toBe(email)
    expect(
      screen.queryByText(/Criar conta|Cadastre-se/)
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Lembrar/)).not.toBeInTheDocument()
  })

  it("'Trocar de usuário' volta à etapa do e-mail, sem o e-mail anterior", async () => {
    const user = await renderLogin()
    await continueWith(user, email)

    await user.click(screen.getByRole("button", { name: "Trocar de usuário" }))

    expect(emailField()).toHaveValue("")
    expect(screen.queryByLabelText(/^Senha/)).not.toBeInTheDocument()
  })

  it("'Esqueceu sua senha?' leva ao pedido de senha nova", async () => {
    const user = await renderLogin()
    await continueWith(user, email)

    expect(
      screen.getByRole("button", { name: "Esqueceu sua senha?" })
    ).toHaveAttribute("href", resetUrl)
  })

  it("'Mostrar senha' mostra a senha, e o mesmo botão a esconde de novo", async () => {
    const user = await renderLogin()
    await continueWith(user, email)
    await user.type(passwordField(), "segredo")

    await user.click(screen.getByRole("button", { name: "Mostrar senha" }))
    expect(passwordField()).toHaveAttribute("type", "text")

    await user.click(screen.getByRole("button", { name: "Ocultar senha" }))
    expect(passwordField()).toHaveAttribute("type", "password")
  })

  it("avisa quando a tecla de maiúsculas está ativada", async () => {
    const user = await renderLogin()
    await continueWith(user, email)

    await user.click(passwordField())
    await user.keyboard("{CapsLock}a")

    expect(passwordField()).toHaveAccessibleDescription(
      "A tecla de maiúsculas está ativada."
    )
  })

  it("'Entrar' envia o e-mail e a senha ao Keycloak e desliga o botão", async () => {
    const user = await renderLogin()
    await continueWith(user, email)
    const submits = watchFormSubmits()
    await user.type(passwordField(), "segredo")

    await user.click(screen.getByRole("button", { name: "Entrar" }))

    const submit = submits.at(-1)
    expect(submit?.wasPrevented).toBe(false)
    expect(submit?.data.get("username")).toBe(email)
    expect(submit?.data.get("password")).toBe("segredo")
    expect(screen.getByRole("button", { name: "Entrando…" })).toBeDisabled()
  })

  it("a página que volta pelo botão do navegador libera o 'Entrar'", async () => {
    const user = await renderLogin()
    await continueWith(user, email)
    watchFormSubmits()
    await user.type(passwordField(), "segredo")
    await user.click(screen.getByRole("button", { name: "Entrar" }))

    restorePageFromCache()

    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled()
  })
})

describe("página devolvida pelo Keycloak com o e-mail", () => {
  it("senha errada abre direto na senha, com 'E-mail ou senha inválidos.' no campo (RN-AUT-07)", async () => {
    await renderLogin({
      login: { username: email },
      messagesPerField: fieldErrors({ username: invalidCredentials }),
    })

    expect(screen.getByText(email)).toBeInTheDocument()
    expect(passwordField()).toHaveAttribute("aria-invalid", "true")
    expect(passwordField()).toHaveAccessibleDescription(invalidCredentials)
    expect(
      screen.getByRole("button", { name: "Trocar de usuário" })
    ).toHaveAttribute("href", restartUrl)
    expect(
      screen.queryByRole("button", { name: "Voltar para o Devkit Produto" })
    ).not.toBeInTheDocument()
    const form = passwordField().form as HTMLFormElement
    expect(new FormData(form).get("username")).toBe(email)
  })

  it("muitas tentativas mostram o aviso e 'Voltar para o Devkit Produto' (RN-AUT-08)", async () => {
    await renderLogin({
      login: { username: email },
      messagesPerField: fieldErrors({ username: tooManyAttempts }),
    })

    expect(passwordField()).toHaveAccessibleDescription(tooManyAttempts)
    expect(
      screen.getByRole("button", { name: "Voltar para o Devkit Produto" })
    ).toHaveAttribute("href", appUrl)
  })

  it("a confirmação do pedido de senha nova abre na senha, como aviso de sucesso (RN-AUT-13)", async () => {
    const sent =
      "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Ele vale por 30 minutos."
    await renderLogin({
      login: { username: email },
      message: { type: "success", summary: sent },
    })

    expect(screen.getByRole("alert")).toHaveTextContent(sent)
    expect(screen.queryByText(/Não foi possível/)).not.toBeInTheDocument()
    expect(passwordField()).not.toHaveAttribute("aria-invalid", "true")
  })

  it("tempo esgotado sem o e-mail fica na etapa do e-mail, com 'Voltar para o Devkit Produto' (RN-AUT-31)", async () => {
    const timeout =
      "O tempo para entrar acabou. Volte ao login e tente de novo."
    await renderLogin({ message: { type: "error", summary: timeout } })

    expect(screen.getByRole("alert")).toHaveTextContent(timeout)
    expect(emailField()).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Voltar para o Devkit Produto" })
    ).toHaveAttribute("href", appUrl)
  })

  it("mensagem do Keycloak sem texto nas regras vira o texto genérico (RN-AUT-31)", async () => {
    await renderLogin({
      message: { type: "error", summary: "Unexpected error when handling." },
    })

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível concluir o login. Volte ao login e tente de novo."
    )
    expect(screen.queryByText(/Unexpected/)).not.toBeInTheDocument()
  })
})

describe("visual do Devkit Produto (RN-AUT-03)", () => {
  it("o painel mostra os textos do produto, e a marca fica no formulário", async () => {
    await renderLogin()
    const panel = screen.getByRole("complementary")

    for (const text of [
      "Acesso seguro",
      "Tudo o que a sua equipe precisa, num só lugar.",
      "Entre com e-mail e senha e, quando pedido, um código de verificação.",
      "Quem administra decide quem entra e quando o acesso acaba.",
      "Funciona no navegador do computador e do celular.",
      "© Devkit Produto",
    ]) {
      expect(within(panel).getByText(text)).toBeInTheDocument()
    }
    // A marca fica acima do formulário, em toda largura de tela, e só ali.
    expect(within(panel).queryByText("Devkit Produto")).not.toBeInTheDocument()
    const brand = within(screen.getByRole("main")).getByText("Devkit Produto")
    const title = screen.getByRole("heading", { level: 1 })
    expect(
      brand.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })
})
