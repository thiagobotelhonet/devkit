import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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
import {
  mockAuthClient,
  resetMockAuth,
  signInMockUser,
} from "@/mocks/auth-client"
import { server } from "@/mocks/node"
import { apiBaseUrl } from "@/shared/api/client"
import { renderAppRoute } from "@/shared/testing/render-app-route"

const meUrl = new URL("identity/users/me", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(resetMockAuth)
afterEach(() => {
  server.resetHandlers()
  vi.restoreAllMocks()
})
afterAll(() => server.close())

it.each(["/", "/login", "/usuarios"])(
  "conta sem vínculo em %s vai para /sem-acesso, não para /login",
  async (path) => {
    signInMockUser()
    server.use(http.get(meUrl, () => new HttpResponse(null, { status: 401 })))

    const { router } = renderAppRoute(path)

    expect(
      await screen.findByRole("heading", {
        name: "Sem acesso ao Devkit Produto",
      })
    ).toBeVisible()
    expect(router.state.location.pathname).toBe("/sem-acesso")
  }
)

it("Sair em /sem-acesso faz a saída completa", async () => {
  signInMockUser()
  server.use(http.get(meUrl, () => new HttpResponse(null, { status: 401 })))
  const signOut = vi.spyOn(mockAuthClient, "signOut").mockResolvedValue()
  vi.spyOn(mockAuthClient, "signIn").mockReturnValue(new Promise(() => {}))

  renderAppRoute("/sem-acesso")
  await userEvent.click(await screen.findByRole("button", { name: "Sair" }))

  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
})

// RN-AUT-01: o perfil Usuário e a conta sem perfil passam pelo login e veem a
// página de conta sem acesso, que só oferece "Sair".
it.each([
  ["Usuário", "user"],
  ["sem perfil", "no-role"],
] as const)(
  "conta com perfil %s vê a página de conta sem acesso",
  async (_, profile) => {
    signInMockUser(profile)

    const { router } = renderAppRoute("/usuarios")

    expect(
      await screen.findByRole("heading", {
        name: "Sem acesso ao Devkit Produto",
      })
    ).toBeVisible()
    expect(
      screen.getByText(
        "Sua conta entrou, mas não tem acesso ao Devkit Produto. Se você já tinha acesso, ele pode ter sido retirado ou a conta, desativada. Fale com quem administra o sistema."
      )
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Sair" })).toBeVisible()
    expect(router.state.location.pathname).toBe("/sem-acesso")
  }
)

it("digitar o endereço da tela Usuários não tira a conta sem acesso da página", async () => {
  signInMockUser("user")
  const { router } = renderAppRoute("/sem-acesso")
  await screen.findByRole("heading", { name: "Sem acesso ao Devkit Produto" })

  await router.navigate({ to: "/usuarios" })

  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/sem-acesso")
  )
})
