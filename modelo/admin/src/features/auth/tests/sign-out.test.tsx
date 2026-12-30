import { screen, waitFor, within } from "@testing-library/react"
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
import {
  SignOutConnectionError,
  SignOutFailedError,
  SignOutRefusedError,
} from "../api/auth.navigation"

const channelName = `${appConfig.storageKey}.auth`
const connectionWarning =
  "Não foi possível conectar ao Devkit Produto. Verifique sua internet e tente de novo."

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

function listenToOtherTabs() {
  const heard = vi.fn()
  const otherTab = new BroadcastChannel(channelName)
  otherTab.onmessage = (event) => heard(event.data)
  return { heard, close: () => otherTab.close() }
}

async function clickSignOut(user: ReturnType<typeof renderAppRoute>["user"]) {
  await user.click(
    await screen.findByRole("button", { name: /demo@example\.com/ })
  )
  const menu = await screen.findByRole("menu")
  await user.click(within(menu).getByRole("menuitem", { name: "Sair" }))
}

// RN-AUT-25: sem confirmação, encerra e vai à página de entrada.
it("sair encerra no BFF e só então avisa as outras abas e vai à página de entrada", async () => {
  const order: string[] = []
  const tabs = listenToOtherTabs()
  vi.spyOn(mockAuthClient, "signOut").mockImplementation(async () => {
    order.push("signOut")
  })
  const signIn = vi.spyOn(mockAuthClient, "signIn").mockImplementation(() => {
    order.push("signIn")
    return new Promise<void>(() => {})
  })
  const { user, queryClient } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ returnTo: "/", prompt: "login" })
  )
  await waitFor(() =>
    expect(tabs.heard).toHaveBeenCalledWith(
      expect.objectContaining({ type: "signed-out" })
    )
  )
  expect(order).toEqual(["signOut", "signIn"])
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  tabs.close()
})

// RN-AUT-28: sem conexão, nada muda: tela, cache e outras abas.
it("sem conexão, mostra o aviso e mantém a tela, o cache e as outras abas", async () => {
  const tabs = listenToOtherTabs()
  vi.spyOn(mockAuthClient, "signOut").mockRejectedValue(
    new SignOutConnectionError()
  )
  const signIn = vi.spyOn(mockAuthClient, "signIn")
  const { user, queryClient } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")
  const cachedBefore = queryClient.getQueryCache().getAll().length

  await clickSignOut(user)

  expect(await screen.findByText(connectionWarning)).toBeVisible()
  expect(screen.getByText("Bruna Costa")).toBeVisible()
  expect(queryClient.getQueryCache().getAll()).toHaveLength(cachedBefore)
  expect(signIn).not.toHaveBeenCalled()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(tabs.heard).not.toHaveBeenCalled()
  tabs.close()
})

it("dois cliques seguidos em Sair fazem uma saída só", async () => {
  let finish: () => void = () => {}
  const signOut = vi.spyOn(mockAuthClient, "signOut").mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      })
  )
  vi.spyOn(mockAuthClient, "signIn").mockReturnValue(
    new Promise<void>(() => {})
  )
  const { user } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)
  await clickSignOut(user).catch(() => {})
  finish()

  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
})

// RN-AUT-29 e RN-AUT-26: a falha do Keycloak mostra "Não foi possível sair"; o
// "Tentar de novo" que dá certo avisa as outras abas e pede a senha no login.
it("com a falha do Keycloak, mostra a página Não foi possível sair, e Tentar de novo sai e avisa as outras abas", async () => {
  const tabs = listenToOtherTabs()
  const signOut = vi
    .spyOn(mockAuthClient, "signOut")
    .mockRejectedValueOnce(new SignOutFailedError())
    .mockResolvedValueOnce()
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))
  const { user, router } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)

  expect(
    await screen.findByRole("heading", { name: "Não foi possível sair" })
  ).toBeVisible()
  expect(
    screen.getByText(
      "Não foi possível concluir a ação. Tente de novo em instantes."
    )
  ).toBeVisible()
  expect(router.state.location.pathname).toBe("/saida")
  expect(tabs.heard).not.toHaveBeenCalled()

  await user.click(screen.getByRole("button", { name: "Tentar de novo" }))

  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(2))
  await waitFor(() =>
    expect(tabs.heard).toHaveBeenCalledWith(
      expect.objectContaining({ type: "signed-out" })
    )
  )
  expect(signIn).toHaveBeenCalledWith({ returnTo: "/", prompt: "login" })
  tabs.close()
})

// A recusa do próprio servidor não culpa a
// conexão da pessoa.
it("a recusa do servidor mostra a mensagem de ação, não a de conexão", async () => {
  vi.spyOn(mockAuthClient, "signOut").mockRejectedValue(
    new SignOutRefusedError(403)
  )
  const { user } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)

  expect(
    await screen.findByText(
      "Não foi possível concluir a ação. Tente de novo em instantes."
    )
  ).toBeVisible()
  expect(screen.queryByText(/Verifique sua/)).not.toBeInTheDocument()
})

// O 401 de uma consulta em voo, que chega
// depois de o BFF apagar a sessão, não troca o destino da saída (RN-AUT-20).
it("o fim da sessão visto por uma consulta durante a saída não leva a aba de volta à página que ela mostrava", async () => {
  vi.spyOn(mockAuthClient, "signOut").mockImplementation(async () => {
    window.dispatchEvent(new Event(sessionExpiredEvent))
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))
  const { user } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ returnTo: "/", prompt: "login" })
  )
  expect(signIn).toHaveBeenCalledTimes(1)
})

// "Saindo" vem da mutação, e acaba com ela.
// A aba que ficou aberta depois de sair volta a reagir ao fim da sessão.
it("depois de a saída terminar, o fim da sessão volta a levar ao login", async () => {
  vi.spyOn(mockAuthClient, "signOut").mockResolvedValue()
  const signIn = vi.spyOn(mockAuthClient, "signIn").mockResolvedValue()
  const { user, queryClient } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)
  await waitFor(() => expect(queryClient.isMutating()).toBe(0))
  signIn.mockClear()
  // A ida ao login foi cancelada (a aba ficou): passada a janela da marca, a aba reage de novo.
  vi.useFakeTimers({ toFake: ["Date"] })
  try {
    vi.setSystemTime(Date.now() + 3_100)
    window.dispatchEvent(new Event(sessionExpiredEvent))

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith(
        expect.objectContaining({ prompt: "login" })
      )
    )
  } finally {
    vi.useRealTimers()
  }
})

it("o aviso de outra aba que chega durante a saída desta não troca o destino", async () => {
  vi.spyOn(mockAuthClient, "signOut").mockImplementation(async () => {
    const otherTab = new BroadcastChannel(channelName)
    otherTab.postMessage({ type: "signed-out", from: "outra-aba" })
    otherTab.close()
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
  const signIn = vi
    .spyOn(mockAuthClient, "signIn")
    .mockReturnValue(new Promise<void>(() => {}))
  const { user } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")

  await clickSignOut(user)

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ returnTo: "/", prompt: "login" })
  )
  expect(signIn).toHaveBeenCalledTimes(1)
})

// Sem rede, a falha da saída não relê nada. A releitura
// falharia por rede e a página de erro da raiz tiraria o aviso e a tela.
it("sem conexão, a saída não relê a sessão nem a tela", async () => {
  vi.spyOn(mockAuthClient, "signOut").mockRejectedValue(
    new SignOutConnectionError()
  )
  const { user } = renderAppRoute("/usuarios")
  await screen.findByText("Bruna Costa")
  const meUrl = new URL("identity/users/me", apiBaseUrl).href
  const requests: string[] = []
  const record = ({ request }: { request: Request }) => {
    requests.push(request.url)
  }
  server.events.on("request:start", record)
  try {
    await clickSignOut(user)

    expect(await screen.findByText(connectionWarning)).toBeVisible()
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(requests.filter((url) => url.startsWith(meUrl))).toEqual([])
    expect(screen.getByText("Bruna Costa")).toBeVisible()
  } finally {
    server.events.removeListener("request:start", record)
  }
})
