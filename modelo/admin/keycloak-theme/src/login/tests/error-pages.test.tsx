import { render, screen } from "@testing-library/react"
import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import { describe, expect, it } from "vitest"
import type { KcContext } from "../KcContext"
import KcPage from "../KcPage"
import { getKcContextMock } from "../login-dev-context"

type PageOverrides<PageId extends KcContext["pageId"]> = DeepPartial<
  Extract<KcContext, { pageId: PageId }>
>

const appUrl = "https://devkit-produto.example.test"
const restartUrl = "https://identity.test/login-actions/restart"
const generic =
  "Não foi possível concluir o login. Volte ao login e tente de novo."
const timeout = "O tempo para entrar acabou. Volte ao login e tente de novo."
const tooManyAttempts =
  "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo."
const expiredLink = "Este link expirou. Peça um novo na tela de login."
const cookies =
  "Para entrar no Devkit Produto, ative os cookies do navegador e tente de novo."

function backToApp() {
  return screen.queryByRole("button", { name: "Voltar para o Devkit Produto" })
}

function backToLogin() {
  return screen.queryByRole("button", { name: "Voltar para a tela de acesso" })
}

async function renderError(
  summary: string,
  overrides: PageOverrides<"error.ftl"> = {}
) {
  render(
    <KcPage
      kcContext={getKcContextMock({
        pageId: "error.ftl",
        overrides: {
          message: { type: "error", summary },
          url: { loginAction: "", loginRestartFlowUrl: restartUrl },
          ...overrides,
        },
      })}
    />
  )
  await screen.findByRole("heading", { name: "Não foi possível continuar" })
}

async function renderInfo(overrides: PageOverrides<"info.ftl">) {
  render(
    <KcPage
      kcContext={getKcContextMock({
        pageId: "info.ftl",
        overrides: {
          messageHeader: undefined,
          requiredActions: undefined,
          actionUri: undefined,
          pageRedirectUri: undefined,
          url: { loginRestartFlowUrl: restartUrl },
          ...overrides,
        },
      })}
    />
  )
  await screen.findByRole("heading", { level: 1 })
}

async function renderPageExpired(
  overrides: PageOverrides<"login-page-expired.ftl">
) {
  render(
    <KcPage
      kcContext={getKcContextMock({
        pageId: "login-page-expired.ftl",
        overrides: { url: { loginRestartFlowUrl: restartUrl }, ...overrides },
      })}
    />
  )
  await screen.findByRole("heading", { name: "A página expirou" })
}

describe("página de erro (RN-AUT-14, RN-AUT-31, RN-AUT-38)", () => {
  it.each([
    ["cookies desativados", cookies, cookies],
    ["link de senha nova vencido ou usado", expiredLink, expiredLink],
    ["cadastro próprio pedido", generic, generic],
    ["console de conta fechado", generic, generic],
    [
      "texto do Keycloak fora das regras",
      "An error occurred, please login again through your application.",
      generic,
    ],
  ])(
    "%s: mostra o texto da regra e a volta a um login novo, sem 'Voltar para o Devkit Produto'",
    async (_, summary, shown) => {
      await renderError(summary)

      expect(screen.getByRole("alert")).toHaveTextContent(shown)
      expect(backToApp()).not.toBeInTheDocument()
      expect(backToLogin()).toHaveAttribute("href", appUrl)
    }
  )

  it.each([
    ["tempo esgotado (loginTimeout)", timeout],
    ["tempo esgotado (expiredCodeMessage)", timeout],
    ["muitas tentativas", tooManyAttempts],
  ])(
    "%s: oferece só 'Voltar para o Devkit Produto', que leva à DEVKIT_PRODUTO_WEB_ORIGIN",
    async (_, summary) => {
      await renderError(summary)

      expect(screen.getByRole("alert")).toHaveTextContent(summary)
      expect(backToApp()).toHaveAttribute("href", appUrl)
      expect(backToLogin()).not.toBeInTheDocument()
    }
  )

  it("sem a DEVKIT_PRODUTO_WEB_ORIGIN, 'Voltar para o Devkit Produto' leva ao reinício do login", async () => {
    await renderError(timeout, {
      properties: { DEVKIT_PRODUTO_WEB_ORIGIN: "" },
    })

    expect(backToApp()).toHaveAttribute("href", restartUrl)
  })
})

describe("página de informação (RN-AUT-16)", () => {
  it("a senha nova salva mostra 'Sua conta foi atualizada.' uma vez, com a volta ao login", async () => {
    await renderInfo({
      message: { type: "info", summary: "Sua conta foi atualizada." },
    })

    expect(
      screen.getByRole("heading", { name: "Sua conta foi atualizada." })
    ).toBeInTheDocument()
    expect(screen.getAllByText("Sua conta foi atualizada.")).toHaveLength(1)
    expect(backToLogin()).toHaveAttribute("href", appUrl)
    expect(backToApp()).not.toBeInTheDocument()
  })

  it("com o cabeçalho que resolve para a mesma frase, a frase também sai uma vez", async () => {
    await renderInfo({
      messageHeader: "accountUpdatedTitle",
      message: { type: "info", summary: "Sua conta foi atualizada." },
    })

    expect(screen.getAllByText("Sua conta foi atualizada.")).toHaveLength(1)
  })

  it("o link vencido mostra o texto da regra", async () => {
    await renderInfo({ message: { type: "error", summary: expiredLink } })

    expect(
      screen.getByRole("heading", { name: expiredLink })
    ).toBeInTheDocument()
    expect(backToApp()).not.toBeInTheDocument()
  })

  it("o erro fora das regras vira o texto genérico", async () => {
    await renderInfo({
      message: { type: "error", summary: "Action expired." },
    })

    expect(screen.getByRole("heading", { name: generic })).toBeInTheDocument()
    expect(screen.queryByText(/Action expired/)).not.toBeInTheDocument()
  })

  it("o tempo esgotado oferece 'Voltar para o Devkit Produto'", async () => {
    await renderInfo({ message: { type: "error", summary: timeout } })

    expect(backToApp()).toHaveAttribute("href", appUrl)
    expect(backToLogin()).not.toBeInTheDocument()
  })
})

describe("página expirada (RN-AUT-31)", () => {
  it("oferece continuar e reiniciar, em pt-BR", async () => {
    await renderPageExpired({})

    expect(
      screen.getByRole("button", { name: "Continuar de onde você parou" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: "Reiniciar o acesso e começar de novo",
      })
    ).toHaveAttribute("href", restartUrl)
    expect(backToApp()).not.toBeInTheDocument()
  })

  it("o tempo esgotado vem com 'Voltar para o Devkit Produto'", async () => {
    await renderPageExpired({ message: { type: "error", summary: timeout } })

    expect(screen.getByRole("alert")).toHaveTextContent(timeout)
    expect(backToApp()).toHaveAttribute("href", appUrl)
  })

  it("o erro fora das regras vira o texto genérico", async () => {
    await renderPageExpired({
      message: { type: "error", summary: "Your session has expired." },
    })

    expect(screen.getByRole("alert")).toHaveTextContent(generic)
    expect(backToApp()).not.toBeInTheDocument()
  })
})
