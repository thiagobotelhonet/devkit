import { screen, waitFor, within } from "@testing-library/react"
import { delay, http } from "msw"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest"
import { resetMockAuth, signInMockUser } from "@/mocks/auth-client"
import { resetMockEntityPlural } from "@/mocks/entity-plural"
import { resetMockUsers } from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { apiBaseUrl } from "@/shared/api/client"
import { renderAppRoute } from "@/shared/testing/render-app-route"
import {
  deleteEntityName,
  updateEntityName,
} from "../api/entity-plural.services"

const firstId = "7b000000-0000-4000-8000-000000000001"
const firstName = "{{Singular}} de exemplo 01"
const itemUrl = new URL("{{caminhoDaApi}}/:id", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  resetMockAuth()
  resetMockUsers()
  resetMockEntityPlural()
  signInMockUser()
})
afterEach(() => {
  server.resetHandlers()
  server.events.removeAllListeners()
})
afterAll(() => server.close())

function requestsOf(method: string) {
  const urls: string[] = []
  server.events.on("request:start", ({ request }) => {
    if (request.method === method) urls.push(request.url)
  })
  return urls
}

async function openList(path = "/{{slug}}") {
  const app = renderAppRoute(path)
  await screen.findByRole("heading", { level: 1, name: "{{Plural}}" })
  return app
}

async function openEdit() {
  const app = renderAppRoute(`/{{slug}}/${firstId}/editar`)
  const name = await screen.findByRole("textbox", { name: "Nome" })
  return { ...app, name }
}

const pathOf = (app: ReturnType<typeof renderAppRoute>) =>
  app.router.state.location.pathname

it("lista em ordem de nome, com a situação e o total", async () => {
  await openList()

  const row = await screen.findByRole("row", { name: /de exemplo 06/ })
  expect(within(row).getByText("Inativ{{o}}")).toBeInTheDocument()
  expect(screen.getByText("Total de {{plural}}: 24")).toBeInTheDocument()
  expect(screen.getAllByRole("row")[1]).toHaveTextContent(firstName)
})

it("busca sem olhar acento nem maiúscula, e a busca fica no endereço", async () => {
  const { router, user } = await openList()

  await user.type(
    await screen.findByRole("searchbox", { name: "Buscar por nome" }),
    "ÉXEMPLO 07"
  )

  expect(
    await screen.findByText("Total de {{plural}}: 1")
  ).toBeInTheDocument()
  expect(router.state.location.search).toEqual({ q: "ÉXEMPLO 07" })
})

it("clicar em editar logo depois de digitar na busca abre a edição", async () => {
  server.use(
    http.get(new URL("identity/users/me", apiBaseUrl).href, async () => {
      await delay(500)
    })
  )
  const app = await openList()
  const edit = await screen.findByRole("link", { name: `Editar: ${firstName}` })

  await app.user.type(
    screen.getByRole("searchbox", { name: "Buscar por nome" }),
    "exemplo"
  )
  await app.user.click(edit)

  expect(
    await screen.findByRole("textbox", { name: "Nome" }, { timeout: 5000 })
  ).toBeInTheDocument()
  expect(pathOf(app)).toBe(`/{{slug}}/${firstId}/editar`)
})

it("filtra pela situação e ordena, e o endereço guarda os dois", async () => {
  const { router, user } = await openList()

  await user.click(await screen.findByRole("button", { name: /^Filtros/ }))
  await user.click(await screen.findByRole("radio", { name: "Inativ{{o}}s" }))
  expect(
    await screen.findByText("Total de {{plural}}: 4")
  ).toBeInTheDocument()
  await user.keyboard("{Escape}")
  await user.click(screen.getByRole("button", { name: "Criad{{o}} em" }))

  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      situacao: "inativ{{o}}s",
      ordenarPor: "createdAt",
    })
  )
})

it("lista sem resultado diz por quê, e limpar traz tudo de volta", async () => {
  const { router, user } = await openList("/{{slug}}?q=nada+assim")

  await screen.findByText("Nada encontrado com essa busca e esses filtros.")
  await user.click(
    screen.getByRole("button", { name: "Limpar busca e filtros" })
  )

  expect(
    await screen.findByText("Total de {{plural}}: 24")
  ).toBeInTheDocument()
  expect(router.state.location.search).toEqual({})
})

it("cria, avisa e abre os detalhes", async () => {
  const app = renderAppRoute("/{{slug}}/novo")
  const { user } = app
  const name = await screen.findByRole("textbox", { name: "Nome" })

  await user.click(screen.getByRole("button", { name: "Salvar" }))
  expect(await screen.findByText("Informe o nome.")).toBeInTheDocument()

  await user.type(name, "  Ana   Lima ")
  await user.click(screen.getByRole("button", { name: "Salvar" }))

  expect(
    await screen.findByText("{{Singular}} criad{{o}}.")
  ).toBeInTheDocument()
  await screen.findByRole("heading", { level: 1, name: "{{Singular}}" })
  expect(screen.getByText("Ana Lima")).toBeInTheDocument()
  expect(pathOf(app)).toMatch(/^\/{{slug}}\/[0-9a-f-]{36}$/)
})

it("nome repetido aparece embaixo do campo, e o que foi digitado fica", async () => {
  const { user } = renderAppRoute("/{{slug}}/novo")
  const name = await screen.findByRole("textbox", { name: "Nome" })

  await user.type(name, firstName.toUpperCase())
  await user.click(screen.getByRole("button", { name: "Salvar" }))

  const message = "Já existe {{um}} {{singular}} com este nome."
  await waitFor(() => expect(name).toHaveAccessibleDescription(message))
  expect(name).toHaveValue(firstName.toUpperCase())
  await waitFor(() => expect(name).toHaveFocus())
  expect(screen.queryByRole("alert", { name: /deu errado/ })).toBeNull()
})

it("edita e volta aos detalhes com o dado novo", async () => {
  const app = await openEdit()

  await app.user.clear(app.name)
  await app.user.type(app.name, "Bia Souza")
  await app.user.click(screen.getByRole("radio", { name: "Inativ{{o}}" }))
  await app.user.click(screen.getByRole("button", { name: "Salvar" }))

  expect(await screen.findByText("Bia Souza")).toBeInTheDocument()
  expect(screen.getByText("Inativ{{o}}")).toBeInTheDocument()
  expect(pathOf(app)).toBe(`/{{slug}}/${firstId}`)
})

it("salvar sem mudar nada avisa e não grava", async () => {
  const { user } = await openEdit()
  const writes = requestsOf("PUT")

  await user.click(screen.getByRole("button", { name: "Salvar" }))

  expect(
    await screen.findByText("Nada mudou: não há o que salvar.")
  ).toBeInTheDocument()
  expect(writes).toEqual([])
})

it("quando outra pessoa grava no meio, nada é gravado por cima e dá para carregar o dado atual", async () => {
  const { user, name } = await openEdit()
  await updateEntityName(firstId, {
    name: "Nome da outra pessoa",
    isActive: true,
    version: 1,
  })

  await user.clear(name)
  await user.type(name, "O meu nome")
  await user.click(screen.getByRole("button", { name: "Salvar" }))
  await screen.findByText(/Outra pessoa alterou/)
  await user.click(
    screen.getByRole("button", { name: "Carregar os dados atuais" })
  )

  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue(
      "Nome da outra pessoa"
    )
  )
})

it("sair com mudança não salva pergunta antes", async () => {
  const app = await openEdit()
  await app.user.type(app.name, " novo")

  await app.user.click(screen.getByRole("button", { name: "Cancelar" }))
  const dialog = await screen.findByRole("alertdialog")
  await app.user.click(
    within(dialog).getByRole("button", { name: "Descartar" })
  )

  await waitFor(() => expect(pathOf(app)).toBe(`/{{slug}}/${firstId}`))
})

it("Cancelar devolve a lista com a busca de antes", async () => {
  const { router, user } = await openList("/{{slug}}?q=exemplo+01")

  await user.click(
    await screen.findByRole("link", { name: `Editar: ${firstName}` })
  )
  await user.click(await screen.findByRole("button", { name: "Cancelar" }))

  await waitFor(() => expect(router.state.location.pathname).toBe("/{{slug}}"))
  expect(router.state.location.search).toEqual({ q: "exemplo 01" })
})

it("quem sai com a gravação no meio não é puxado de volta", async () => {
  server.use(
    http.put(itemUrl, async () => {
      await delay(150)
    })
  )
  const app = await openEdit()
  await app.user.type(app.name, " novo")
  await app.user.click(screen.getByRole("button", { name: "Salvar" }))

  await app.router.navigate({ to: "/{{slug}}", ignoreBlocker: true })

  expect(
    await screen.findByText("{{Singular}} salv{{o}}.")
  ).toBeInTheDocument()
  expect(pathOf(app)).toBe("/{{slug}}")
})

it("excluir na lista pede confirmação e tira a linha", async () => {
  const { user } = await openList()

  await user.click(
    await screen.findByRole("button", { name: `Excluir: ${firstName}` })
  )
  const dialog = await screen.findByRole("alertdialog", {
    name: `Excluir ${firstName}?`,
  })
  await user.click(within(dialog).getByRole("button", { name: "Excluir" }))

  expect(
    await screen.findByText("{{Singular}} excluíd{{o}}.")
  ).toBeInTheDocument()
  expect(
    await screen.findByText("Total de {{plural}}: 23")
  ).toBeInTheDocument()
})

it("excluir nos detalhes volta para a lista", async () => {
  const app = renderAppRoute(`/{{slug}}/${firstId}`)

  await app.user.click(await screen.findByRole("button", { name: "Excluir" }))
  const dialog = await screen.findByRole("alertdialog")
  await app.user.click(within(dialog).getByRole("button", { name: "Excluir" }))

  await screen.findByRole("heading", { level: 1, name: "{{Plural}}" })
  expect(pathOf(app)).toBe("/{{slug}}")
})

it("{{singular}} que não existe mostra a saída, e endereço fora do formato nem chama a API", async () => {
  await deleteEntityName(firstId)
  const app = renderAppRoute(`/{{slug}}/${firstId}`)
  await screen.findByText("{{Singular}} não encontrad{{o}}")

  const reads = requestsOf("GET")
  await app.router.navigate({ to: "/{{slug}}/$id", params: { id: "abc" } })

  await waitFor(() => expect(pathOf(app)).toBe("/{{slug}}/abc"))
  expect(
    screen.getByText("{{Singular}} não encontrad{{o}}")
  ).toBeInTheDocument()
  expect(reads.filter((url) => url.includes("{{caminhoDaApi}}"))).toEqual([])
})
