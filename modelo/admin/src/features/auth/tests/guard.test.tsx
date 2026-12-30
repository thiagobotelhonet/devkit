import { screen, waitFor, within } from "@testing-library/react"
import { HttpResponse, http } from "msw"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest"
import { appConfig } from "@/config/app"
import { firstNavigationTarget } from "@/config/navigation"
import {
  endMockSession,
  mockAuthClient,
  resetMockAuth,
  signInMockUser,
} from "@/mocks/auth-client"
import { resetMockUsers } from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { unauthorized } from "@/mocks/problem"
import { apiBaseUrl, sessionExpiredEvent } from "@/shared/api/client"
import { renderAppRoute } from "@/shared/testing/render-app-route"

const usersUrl = new URL("identity/users", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  resetMockAuth()
  resetMockUsers()
})
afterEach(() => {
  server.resetHandlers()
  vi.restoreAllMocks()
})
afterAll(() => server.close())

/* O login sai da página: no teste, a ida ao Keycloak nunca termina. */
function spySignIn() {
  return vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))
}

// RN-AUT-02: sem sessão, direto à página de entrada, sem tela do Devkit Produto.
it.each([
  ["/usuarios?pagina=2", "/usuarios?pagina=2"],
  ["/", "/"],
  ["/sem-acesso", "/"],
])("sem sessão, %s vai direto à página de entrada", async (path, returnTo) => {
  const signIn = spySignIn()

  renderAppRoute(path)

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ returnTo, prompt: undefined })
  )
  expect(screen.queryByText(/Bem-vindo de volta/)).not.toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: "Entrar" })
  ).not.toBeInTheDocument()
})

it("o endereço antigo /login só redireciona", async () => {
  const signIn = spySignIn()

  renderAppRoute("/login?voltarPara=%2Fusuarios&manual=true")

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({
      returnTo: "/usuarios",
      prompt: undefined,
    })
  )
  expect(
    screen.queryByRole("button", { name: "Entrar" })
  ).not.toBeInTheDocument()
})

it("com sessão, /login vai ao destino pedido", async () => {
  signInMockUser()

  const { router } = renderAppRoute(
    "/login?voltarPara=%2Fusuarios%3Fpagina%3D2"
  )

  await waitFor(() => expect(router.state.location.pathname).toBe("/usuarios"))
  expect(router.state.location.search).toEqual({ pagina: 2 })
})

// RN-AUT-20: o endereço inicial leva à primeira tela do menu.
it("RN-AUT-20 com sessão, o endereço inicial vai para a primeira tela do menu", async () => {
  signInMockUser()

  const { router } = renderAppRoute("/")

  await waitFor(() =>
    expect(router.state.location.pathname).toBe(
      firstNavigationTarget(["Administrator"])
    )
  )
  const menu = await screen.findByRole("navigation", { name: "Principal" })
  expect(within(menu).getAllByRole("link")[0]).toHaveAttribute(
    "aria-current",
    "page"
  )
})

it("a aba do navegador diz a tela aberta", async () => {
  signInMockUser()

  const { router } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  expect(router.state.matches[0].meta).toContainEqual({
    title: `Usuários · ${appConfig.name}`,
  })
})

// RN-AUT-22: a sessão terminada leva ao login, pedindo a senha, com o destino
// da ação.
it("a sessão que termina com a tela aberta vai ao login com prompt=login", async () => {
  signInMockUser()
  const { router } = renderAppRoute("/usuarios?pagina=2")
  await waitFor(() => expect(router.state.location.pathname).toBe("/usuarios"))
  const signIn = spySignIn()

  endMockSession()
  window.dispatchEvent(new Event(sessionExpiredEvent))

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({
      returnTo: "/usuarios?pagina=2",
      prompt: "login",
    })
  )
})

it("a navegação depois de a sessão terminar vai ao login com o destino dela", async () => {
  signInMockUser()
  const { router } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")
  const signIn = spySignIn()

  endMockSession()
  void router.navigate({ to: "/usuarios", search: { pagina: 2 } })

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({
      returnTo: "/usuarios?pagina=2",
      prompt: "login",
    })
  )
})

it("salvar com a sessão terminada não mostra mensagem", async () => {
  signInMockUser()
  const { user } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")
  const signIn = spySignIn()
  server.use(http.post(usersUrl, () => unauthorized()))

  await user.click(screen.getByRole("button", { name: "Vincular usuário" }))
  const dialog = within(
    await screen.findByRole("dialog", { name: "Vincular usuário" })
  )
  await user.type(dialog.getByLabelText(/ID no Keycloak/), "rita-keycloak")
  await user.type(dialog.getByLabelText(/^Nome/), "Rita Souza")
  await user.type(dialog.getByLabelText(/E-mail/), "rita.souza@exemplo.com.br")
  await user.click(dialog.getByRole("button", { name: "Vincular" }))

  await waitFor(() => expect(signIn).toHaveBeenCalled())
  expect(signIn.mock.calls[0][0]).toMatchObject({ prompt: "login" })
  expect(
    screen.queryByText("Sua sessão terminou. Entre de novo.")
  ).not.toBeInTheDocument()
})

// /saida sem sessão vai à página de entrada. Quem chegou
// ali tentou sair, então o login pede a senha (RN-AUT-02, RN-AUT-25).
it("sem sessão, /saida vai direto à página de entrada, pedindo a senha", async () => {
  const signIn = spySignIn()

  renderAppRoute("/saida")

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ returnTo: "/", prompt: "login" })
  )
  expect(
    screen.queryByRole("heading", { name: "Não foi possível sair" })
  ).not.toBeInTheDocument()
})

// Sem conseguir ler a sessão, /saida
// continua mostrando a falha e o "Tentar de novo" (RN-AUT-29).
it("com a sessão ilegível (502), /saida continua mostrando Não foi possível sair", async () => {
  signInMockUser()
  server.use(
    http.get(new URL("identity/users/me", apiBaseUrl).href, () =>
      HttpResponse.json(
        { status: 502, title: "Serviço indisponível" },
        { status: 502 }
      )
    )
  )

  renderAppRoute("/saida")

  expect(
    await screen.findByRole("heading", { name: "Não foi possível sair" })
  ).toBeVisible()
  expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeVisible()
})
