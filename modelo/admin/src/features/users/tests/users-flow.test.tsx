import { screen, waitFor, within } from "@testing-library/react"
import { HttpResponse, http } from "msw"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest"
import { resetMockAuth, signInMockUser } from "@/mocks/auth-client"
import {
  deactivateMockAdministrator,
  mockUser,
  resetMockUsers,
} from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { apiBaseUrl } from "@/shared/api/client"
import { resourceDeniedMessage } from "@/shared/components/action-request-error"
import { renderAppRoute } from "@/shared/testing/render-app-route"
import { updateUserAccess } from "../api/users.services"
import { ownDeactivationReason } from "../components/users-row-actions"

const meUrl = new URL("identity/users/me", apiBaseUrl).href
const usersUrl = new URL("identity/users", apiBaseUrl).href
const accessUrl = new URL("identity/users/:userId/access", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  resetMockAuth()
  resetMockUsers()
  signInMockUser()
})
afterEach(() => {
  server.resetHandlers()
  server.events.removeAllListeners()
})
afterAll(() => server.close())

function rowOf(name: string) {
  return within(screen.getByRole("row", { name: new RegExp(name) }))
}

async function openUsers(path = "/usuarios") {
  const app = renderAppRoute(path)
  await screen.findByRole("heading", { level: 1, name: "Usuários" })
  await screen.findByText("Bruna Costa")
  return app
}

function problem(status: number, body: Record<string, unknown>) {
  return HttpResponse.json(
    { status, ...body },
    { status, headers: { "Content-Type": "application/problem+json" } }
  )
}

it("lista a primeira página com nome, e-mail e situação", async () => {
  await openUsers()

  expect(screen.getByText("Total de usuários: 25")).toBeInTheDocument()
  expect(screen.getByText("Página 1 de 2")).toBeInTheDocument()
  expect(rowOf("Bruna Costa").getByText("Ativo")).toBeInTheDocument()
  expect(rowOf("Eduardo Lima").getByText("Inativo")).toBeInTheDocument()
  expect(
    screen.queryByRole("columnheader", { name: "ID no Keycloak" })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole("columnheader", { name: "Nome" })
  ).not.toHaveAttribute("aria-sort")
})

it("a paginação escreve a página no endereço", async () => {
  const { router, user } = await openUsers()

  await user.click(
    screen.getByRole("button", { name: "Ir para a próxima página" })
  )

  await screen.findByText("Página 2 de 2")
  expect(router.state.location.search).toEqual({ pagina: 2 })
  expect(await screen.findByText("Zeca Monteiro")).toBeInTheDocument()
})

it("endereço com valor estranho cai no padrão", async () => {
  const { router } = await openUsers("/usuarios?pagina=abc&porPagina=500")

  expect(screen.getByText("Página 1 de 2")).toBeInTheDocument()
  expect(router.state.location.search).toEqual({})
})

it("a própria conta não pode ser desativada, e o motivo aparece", async () => {
  const { user } = await openUsers()

  const deactivate = rowOf(mockUser.userName).getByRole("button", {
    name: /^Desativar: Alex Silva/,
  })
  expect(deactivate).toHaveAttribute("aria-disabled", "true")
  expect(deactivate).toHaveAccessibleName(
    `Desativar: Alex Silva. ${ownDeactivationReason}.`
  )

  await user.hover(deactivate)
  expect(await screen.findByText(ownDeactivationReason)).toBeInTheDocument()

  await user.click(deactivate)
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
})

it("desativar pede confirmação, avisa e recarrega a lista", async () => {
  const { user } = await openUsers()

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog", {
    name: "Desativar Bruna Costa?",
  })
  expect(dialog).toHaveTextContent("perde o acesso ao Devkit Produto na hora")

  await user.click(within(dialog).getByRole("button", { name: "Desativar" }))

  expect(await screen.findByText("Usuário desativado.")).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  )
  expect(rowOf("Bruna Costa").getByText("Inativo")).toBeInTheDocument()
  expect(
    rowOf("Bruna Costa").getByRole("button", { name: "Reativar: Bruna Costa" })
  ).toBeInTheDocument()
})

it("cancelar a confirmação não grava nada", async () => {
  const { user } = await openUsers()
  const writes: string[] = []
  server.events.on("request:start", ({ request }) => {
    if (request.method === "PUT") writes.push(request.url)
  })

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Cancelar" }))

  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  )
  expect(writes).toEqual([])
})

it("erro da API aparece no diálogo, que continua aberto e deixa tentar de novo", async () => {
  server.use(
    http.put(accessUrl, () =>
      problem(409, {
        title: "Conflito",
        code: "Identity.SelfDeactivation",
        detail: "Use outro administrador para desativar esta conta.",
      })
    )
  )
  const { user } = await openUsers()

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog")
  const confirm = within(dialog).getByRole("button", { name: "Desativar" })
  await user.click(confirm)

  expect(
    await within(dialog).findByText(
      "Use outro administrador para desativar esta conta."
    )
  ).toBeInTheDocument()
  expect(screen.getByRole("alertdialog")).toBeInTheDocument()
  expect(confirm).toBeEnabled()
})

it("RN-UP-48 · quem é desativado durante a gravação lê o motivo na janela, que continua aberta", async () => {
  const { user } = await openUsers()
  deactivateMockAdministrator()

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Desativar" }))

  expect(
    await within(dialog).findByText(resourceDeniedMessage)
  ).toBeInTheDocument()
  expect(
    within(dialog).queryByText("Acesso ao recurso não autorizado.")
  ).not.toBeInTheDocument()
  /* Recarregar a lista aqui responderia 401 e tiraria a pessoa da tela antes de ela ler. */
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(dialog).toBeInTheDocument()
  expect(dialog).toHaveTextContent(resourceDeniedMessage)
})

it("encerrar sessões pede confirmação e grava revokeTokens", async () => {
  const bodies: unknown[] = []
  server.events.on("request:start", async ({ request }) => {
    if (request.method === "PUT") bodies.push(await request.clone().json())
  })
  const { user } = await openUsers()

  await user.click(
    rowOf("Bruna Costa").getByRole("button", {
      name: "Encerrar sessões: Bruna Costa",
    })
  )
  const dialog = await screen.findByRole("alertdialog", {
    name: "Encerrar as sessões de Bruna Costa?",
  })
  expect(dialog).toHaveTextContent(
    "Os acessos que o Devkit Produto já recebeu para esta conta deixam de valer na API."
  )
  expect(dialog).toHaveTextContent("A sessão no Keycloak continua")
  await user.click(
    within(dialog).getByRole("button", { name: "Encerrar sessões" })
  )

  expect(
    await screen.findByText("Sessões encerradas no Devkit Produto.")
  ).toBeInTheDocument()
  expect(bodies).toEqual([{ isActive: true, revokeTokens: true }])
})

it("reativar pede confirmação e volta a situação para Ativo", async () => {
  const { user } = await openUsers()

  await user.click(
    rowOf("Eduardo Lima").getByRole("button", {
      name: "Reativar: Eduardo Lima",
    })
  )
  const dialog = await screen.findByRole("alertdialog", {
    name: "Reativar Eduardo Lima?",
  })
  await user.click(within(dialog).getByRole("button", { name: "Reativar" }))

  expect(await screen.findByText("Usuário reativado.")).toBeInTheDocument()
  await waitFor(() =>
    expect(rowOf("Eduardo Lima").getByText("Ativo")).toBeInTheDocument()
  )
})

it("sem permissão na API, mostra o erro com nova tentativa", async () => {
  server.use(
    http.get(usersUrl, () =>
      problem(403, { title: "Acesso negado", code: "Forbidden" })
    )
  )
  renderAppRoute("/usuarios")

  const alert = await screen.findByRole("alert")
  expect(alert).toHaveTextContent("Acesso negado")
  expect(
    within(alert).getByRole("button", { name: "Tentar novamente" })
  ).toBeInTheDocument()
})

it("lista vazia diz que não há usuário vinculado", async () => {
  server.use(
    http.get(usersUrl, () =>
      HttpResponse.json({
        items: [],
        page: 1,
        pageSize: 20,
        total: 0,
        totalPages: 0,
      })
    )
  )
  renderAppRoute("/usuarios")

  expect(
    await screen.findByText("Nenhum usuário vinculado.")
  ).toBeInTheDocument()
})

// Com a API aceitando a conta sem o perfil (a recusa da RN-AUT-01 desligada),
// a tela não decide permissão e não entra em laço: vai à página de conta sem acesso.
it("quem não é administrador vai para a página de conta sem acesso", async () => {
  server.use(
    http.get(meUrl, () => HttpResponse.json({ ...mockUser, roles: ["User"] }))
  )
  const { router } = renderAppRoute("/usuarios")

  await screen.findByRole("heading", { name: "Sem acesso ao Devkit Produto" })
  expect(router.state.location.pathname).toBe("/sem-acesso")
  expect(
    screen.queryByRole("link", { name: "Usuários" })
  ).not.toBeInTheDocument()
})

const brunaId = "6a000000-0000-4000-8000-000000000001"

it("depois de desativar, o foco volta ao botão da mesma linha", async () => {
  const { user } = await openUsers()

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Desativar" }))

  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  )
  await waitFor(() =>
    expect(document.activeElement).toBe(
      rowOf("Bruna Costa").getByRole("button", {
        name: "Reativar: Bruna Costa",
      })
    )
  )
})

it("enquanto grava, nem Esc nem Cancelar fecham a confirmação", async () => {
  let release = () => {}
  server.use(
    http.put(accessUrl, async () => {
      await new Promise<void>((resolve) => {
        release = resolve
      })
      return HttpResponse.json({
        id: brunaId,
        isActive: false,
        tokensValidAfter: new Date().toISOString(),
      })
    })
  )
  const { user } = await openUsers()

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Desativar" }))
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "Cancelar" })
    ).toBeDisabled()
  )

  await user.keyboard("{Escape}")
  await user.click(within(dialog).getByRole("button", { name: "Cancelar" }))
  expect(screen.getByRole("alertdialog")).toBeInTheDocument()

  release()
  expect(await screen.findByText("Usuário desativado.")).toBeInTheDocument()
})

it("na própria linha, encerrar sessões avisa que vale também para esta aba", async () => {
  const { user } = await openUsers()

  await user.click(
    rowOf(mockUser.userName).getByRole("button", {
      name: "Encerrar sessões: Alex Silva",
    })
  )

  expect(
    await screen.findByRole("alertdialog", {
      name: "Encerrar as sessões de Alex Silva?",
    })
  ).toHaveTextContent("inclusive o desta aba")
})

it("encerrar sessões de quem outro administrador desativou não reativa a conta", async () => {
  const writes: string[] = []
  const { user } = await openUsers()
  await updateUserAccess(brunaId, { isActive: false, revokeTokens: false })
  server.events.on("request:start", ({ request }) => {
    if (request.method === "PUT") writes.push(request.url)
  })

  await user.click(
    rowOf("Bruna Costa").getByRole("button", {
      name: "Encerrar sessões: Bruna Costa",
    })
  )
  const dialog = await screen.findByRole("alertdialog")

  await waitFor(() =>
    expect(dialog).toHaveTextContent("Esta conta não está mais ativa")
  )
  const confirm = within(dialog).getByRole("button", {
    name: "Encerrar sessões",
  })
  expect(confirm).toBeDisabled()
  await user.click(confirm)
  expect(writes).toEqual([])
})

it("gravação incerta recarrega a lista para dar o que conferir", async () => {
  server.use(
    http.put(accessUrl, () =>
      problem(503, { title: "Indisponível", code: "CommitOutcomeUnknown" })
    )
  )
  const reads: string[] = []
  const { user } = await openUsers()
  server.events.on("request:start", ({ request }) => {
    if (request.method === "GET" && request.url.split("?")[0] === usersUrl)
      reads.push(request.url)
  })

  await user.click(
    rowOf("Bruna Costa").getByRole("button", { name: "Desativar: Bruna Costa" })
  )
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Desativar" }))

  expect(
    await within(dialog).findByText(/Confira os dados antes de tentar de novo/)
  ).toBeInTheDocument()
  await waitFor(() => expect(reads).not.toHaveLength(0))
})

it("página depois da última vira a última, sem empilhar no histórico", async () => {
  const { router } = renderAppRoute("/usuarios?pagina=99")

  expect(await screen.findByText("Página 2 de 2")).toBeInTheDocument()
  expect(router.state.location.search).toEqual({ pagina: 2 })
  expect(router.history.length).toBe(1)
})
