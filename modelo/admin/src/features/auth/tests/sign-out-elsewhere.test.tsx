import { screen, waitFor } from "@testing-library/react"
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
import {
  mockAuthClient,
  resetMockAuth,
  signInMockUser,
} from "@/mocks/auth-client"
import { resetMockUsers } from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { apiBaseUrl, sessionExpiredEvent } from "@/shared/api/client"
import { renderAppRoute } from "@/shared/testing/render-app-route"

const channelName = `${appConfig.storageKey}.auth`
const meUrl = new URL("identity/users/me", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  resetMockAuth()
  resetMockUsers()
  signInMockUser()
})
afterEach(() => {
  server.resetHandlers()
  vi.restoreAllMocks()
})
afterAll(() => server.close())

/* A outra aba saiu e avisa pelo canal, que aqui é outro canal com o mesmo nome. */
function otherTabSignsOut() {
  resetMockAuth()
  const otherTab = new BroadcastChannel(channelName)
  otherTab.postMessage({ type: "signed-out", from: "outra-aba" })
  otherTab.close()
}

// RN-AUT-26: na hora, direto à página de entrada, pedindo a senha, de volta à
// página que a aba mostrava.
it("a saída em outra aba leva esta ao login com prompt=login, sem o dado em cache", async () => {
  const { queryClient } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))

  otherTabSignsOut()

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({
      returnTo: "/usuarios",
      prompt: "login",
    })
  )
  const cached = queryClient
    .getQueryCache()
    .getAll()
    .map((query) => JSON.stringify(query.state.data ?? null))
  expect(cached.join()).not.toContain("Bruna Costa")
})

it("a página de conta sem acesso também sai quando outra aba sai", async () => {
  server.use(
    http.get(meUrl, () =>
      HttpResponse.json(
        {
          status: 401,
          title: "Conta sem acesso.",
          code: "Identity.LocalAccountNotActive",
        },
        { status: 401 }
      )
    )
  )
  renderAppRoute("/sem-acesso")
  await screen.findByRole("heading", { name: "Sem acesso ao Devkit Produto" })
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))

  otherTabSignsOut()

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({
      returnTo: "/sem-acesso",
      prompt: "login",
    })
  )
})

// O aviso de outra aba limpa o cache, uma consulta relê e
// recebe o 401 de sessão terminada. A aba vai ao login uma vez só; uma segunda
// ida recarregaria a página de entrada enquanto a pessoa já entra (RN-AUT-26).
it("a aba avisada vai ao login uma vez só, mesmo com o 401 de uma consulta logo depois", async () => {
  renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))

  otherTabSignsOut()
  await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  const { isLeavingToSignIn } = await import("../api/auth.navigation")
  expect(isLeavingToSignIn()).toBe(true)
  window.dispatchEvent(new Event(sessionExpiredEvent))
  // O handler da raiz volta logo na marca, sem limpar o cache nem ir ao login.
  await new Promise((resolve) => setTimeout(resolve, 300))

  expect(signIn).toHaveBeenCalledTimes(1)
})

it("uma segunda ida que pede a senha passa na frente da primeira, que não pedia", async () => {
  const { startSignIn } = await import("../api/auth.services")
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))

  void startSignIn({ returnTo: "/usuarios" })
  void startSignIn({ returnTo: "/usuarios" })
  void startSignIn({ returnTo: "/", prompt: "login" })
  void startSignIn({ returnTo: "/usuarios" })

  expect(signIn.mock.calls).toEqual([
    [{ returnTo: "/usuarios", prompt: undefined }],
    [{ returnTo: "/", prompt: "login" }],
  ])
})

it("a marca da ida ao login vence sozinha: uma ida cancelada não impede a próxima", async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  try {
    const { startSignIn } = await import("../api/auth.services")
    const signIn = vi
      .spyOn(mockAuthClient, "signIn")
      .mockReturnValue(new Promise<void>(() => {}))

    void startSignIn({ returnTo: "/usuarios" })
    vi.setSystemTime(Date.now() + 3_100)
    void startSignIn({ returnTo: "/usuarios" })

    expect(signIn).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})
