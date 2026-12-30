import { QueryClientProvider } from "@tanstack/react-query"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HttpResponse, http } from "msw"
import { toast } from "sonner"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest"
import { resetMockAuth, signInMockUser } from "@/mocks/auth-client"
import {
  deactivateMockAdministrator,
  resetMockUsers,
} from "@/mocks/identity-users"
import { server } from "@/mocks/node"
import { apiBaseUrl } from "@/shared/api/client"
import { createQueryClient } from "@/shared/api/query-client"
import { resourceDeniedMessage } from "@/shared/components/action-request-error"
import { usersKeys } from "../api/users.queries"
import { UsersLinkDialog } from "../components/users-link-dialog"

const usersUrl = new URL("identity/users", apiBaseUrl).href

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  resetMockAuth()
  resetMockUsers()
  signInMockUser()
})
afterEach(() => {
  server.resetHandlers()
  server.events.removeAllListeners()
  vi.restoreAllMocks()
})
afterAll(() => server.close())

function renderDialog() {
  const queryClient = createQueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <UsersLinkDialog />
    </QueryClientProvider>
  )
  return { queryClient, user: userEvent.setup() }
}

async function openForm() {
  const app = renderDialog()
  await app.user.click(screen.getByRole("button", { name: "Vincular usuário" }))
  const dialog = await screen.findByRole("dialog", { name: "Vincular usuário" })
  return { ...app, dialog: within(dialog) }
}

function field(dialog: ReturnType<typeof within>, label: RegExp) {
  return dialog.getByLabelText(label)
}

it("os campos têm rótulo, são obrigatórios e o ID explica onde achar", async () => {
  const { dialog } = await openForm()

  const subject = field(dialog, /ID no Keycloak/)
  expect(subject).toBeRequired()
  expect(subject).toHaveAccessibleDescription(
    "No Keycloak, abra Users, escolha a pessoa e copie o ID da aba Details."
  )
  expect(field(dialog, /^Nome/)).toBeRequired()
  expect(field(dialog, /E-mail/)).toBeRequired()
  expect(dialog.getByRole("button", { name: "Fechar" })).toBeInTheDocument()
})

it("enviar vazio aponta cada campo obrigatório, sem chamar a API", async () => {
  const calls = vi.fn()
  server.events.on("request:start", calls)
  const { dialog, user } = await openForm()

  await user.click(dialog.getByRole("button", { name: "Vincular" }))

  const subject = field(dialog, /ID no Keycloak/)
  await waitFor(() => expect(subject).toHaveAttribute("aria-invalid", "true"))
  expect(subject).toHaveAccessibleDescription(
    expect.stringContaining("Informe o ID do usuário no Keycloak.")
  )
  expect(field(dialog, /^Nome/)).toHaveAccessibleDescription("Informe o nome.")
  expect(field(dialog, /E-mail/)).toHaveAccessibleDescription(
    "Informe o e-mail."
  )
  expect(calls).not.toHaveBeenCalled()
})

it("enviar vazio leva o cursor ao primeiro campo com erro (FRM-09)", async () => {
  const { dialog, user } = await openForm()
  await user.type(field(dialog, /^Nome/), "Ana")

  await user.click(dialog.getByRole("button", { name: "Vincular" }))

  await waitFor(() => expect(field(dialog, /ID no Keycloak/)).toHaveFocus())
})

it("e-mail inválido mostra a mensagem no campo", async () => {
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana{Enter}")

  await waitFor(() =>
    expect(field(dialog, /E-mail/)).toHaveAccessibleDescription(
      "Informe um e-mail válido."
    )
  )
})

it("caractere que a API não grava fica no campo, sem chamar a API", async () => {
  const posts: string[] = []
  server.events.on("request:start", ({ request }) => {
    if (request.method === "POST") posts.push(request.url)
  })
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.click(field(dialog, /^Nome/))
  await user.paste("Ana\tLima")
  await user.type(field(dialog, /E-mail/), "ana@example.com{Enter}")

  await waitFor(() =>
    expect(field(dialog, /^Nome/)).toHaveAccessibleDescription(
      "Há caracteres que não podem ser gravados, como a tabulação."
    )
  )
  expect(posts).toEqual([])
})

it("403 Authorization.ResourceDenied explica que nada foi gravado", async () => {
  deactivateMockAdministrator()
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana@example.com{Enter}")

  expect(await dialog.findByText(resourceDeniedMessage)).toBeInTheDocument()
  expect(screen.getByRole("dialog")).toBeInTheDocument()
})

it("erros de campo da API ficam ligados aos campos", async () => {
  server.use(
    http.post(usersUrl, () =>
      HttpResponse.json(
        {
          status: 400,
          title: "Requisição inválida",
          code: "Validation",
          errors: {
            Subject: ["O campo Subject é obrigatório."],
            UserEmail: ["O campo UserEmail deve ser um e-mail válido."],
          },
        },
        {
          status: 400,
          headers: { "Content-Type": "application/problem+json" },
        }
      )
    )
  )
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana@example.com{Enter}")

  await waitFor(() =>
    expect(field(dialog, /E-mail/)).toHaveAccessibleDescription(
      "O campo UserEmail deve ser um e-mail válido."
    )
  )
  expect(field(dialog, /ID no Keycloak/)).toHaveAccessibleDescription(
    expect.stringContaining("O campo Subject é obrigatório.")
  )
  expect(dialog.queryByText("Requisição inválida")).not.toBeInTheDocument()

  await user.type(field(dialog, /E-mail/), "x")
  expect(field(dialog, /E-mail/)).not.toHaveAttribute("aria-invalid")
})

it("identidade já vinculada mostra o detail da API no campo do ID", async () => {
  const { dialog, user } = await openForm()

  await user.type(
    field(dialog, /ID no Keycloak/),
    "c0000000-0000-4000-8000-000000000001"
  )
  await user.type(field(dialog, /^Nome/), "Bruna")
  await user.type(field(dialog, /E-mail/), "bruna@example.com{Enter}")

  await waitFor(() =>
    expect(field(dialog, /ID no Keycloak/)).toHaveAccessibleDescription(
      expect.stringContaining("Identidade já vinculada.")
    )
  )
  expect(screen.getByRole("dialog")).toBeInTheDocument()
})

it("gravação incerta mostra o aviso de conferir no formulário", async () => {
  server.use(
    http.post(usersUrl, () =>
      HttpResponse.json(
        { status: 503, title: "Indisponível", code: "CommitOutcomeUnknown" },
        {
          status: 503,
          headers: { "Content-Type": "application/problem+json" },
        }
      )
    )
  )
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana@example.com{Enter}")

  expect(
    await dialog.findByText(
      "Não foi possível confirmar se a gravação aconteceu. Confira os dados antes de tentar de novo."
    )
  ).toBeInTheDocument()
  expect(dialog.getByRole("button", { name: "Vincular" })).toBeEnabled()
})

it("Enter repetido envia uma vez só, com o botão desligado enquanto envia", async () => {
  let release = () => {}
  const posts = vi.fn()
  server.use(
    http.post(usersUrl, async () => {
      posts()
      await new Promise<void>((resolve) => {
        release = resolve
      })
      return HttpResponse.json(
        { id: "9d1e2f3a-0000-4000-8000-000000000001", subject: "abc" },
        { status: 201 }
      )
    })
  )
  const { dialog, user, queryClient } = await openForm()
  const invalidate = vi.spyOn(queryClient, "invalidateQueries")
  const success = vi.spyOn(toast, "success")

  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana@example.com{Enter}{Enter}")

  await waitFor(() =>
    expect(dialog.getByRole("button", { name: "Vincular" })).toBeDisabled()
  )
  await user.keyboard("{Enter}")
  release()

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )
  expect(success).toHaveBeenCalledWith("Usuário vinculado.")
  expect(posts).toHaveBeenCalledTimes(1)
  expect(invalidate).toHaveBeenCalledWith({ queryKey: usersKeys.lists() })
})

it("fechar descarta o que foi digitado, sem perguntar", async () => {
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /^Nome/), "Ana")
  await user.click(dialog.getByRole("button", { name: "Cancelar" }))
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )

  await user.click(screen.getByRole("button", { name: "Vincular usuário" }))
  const reopened = within(await screen.findByRole("dialog"))
  expect(field(reopened, /^Nome/)).toHaveValue("")
})

function holdPost() {
  const control = { release: () => {}, posts: [] as unknown[] }
  server.use(
    http.post(usersUrl, async ({ request }) => {
      control.posts.push(await request.json())
      await new Promise<void>((resolve) => {
        control.release = resolve
      })
      return HttpResponse.json(
        { id: "9d1e2f3a-0000-4000-8000-000000000001", subject: "abc" },
        { status: 201 }
      )
    })
  )
  return control
}

it("dois envios no mesmo instante, antes do botão desligar, gravam uma vez", async () => {
  const post = holdPost()
  const { dialog, user } = await openForm()
  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana@example.com")

  const form = field(dialog, /E-mail/).closest("form")
  if (!form) throw new Error("form not found")
  fireEvent.submit(form)
  fireEvent.submit(form)

  await waitFor(() => expect(post.posts).toHaveLength(1))
  post.release()
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )
  expect(post.posts).toHaveLength(1)
})

it("enquanto grava, Esc, Cancelar e o X não fecham a janela", async () => {
  const post = holdPost()
  const { dialog, user } = await openForm()
  await user.type(field(dialog, /ID no Keycloak/), "abc")
  await user.type(field(dialog, /^Nome/), "Ana")
  await user.type(field(dialog, /E-mail/), "ana@example.com{Enter}")

  await waitFor(() =>
    expect(dialog.getByRole("button", { name: "Cancelar" })).toBeDisabled()
  )
  expect(
    dialog.queryByRole("button", { name: "Fechar" })
  ).not.toBeInTheDocument()
  expect(field(dialog, /^Nome/)).toHaveAttribute("readonly")
  await user.keyboard("{Escape}")
  expect(screen.getByRole("dialog")).toBeInTheDocument()

  post.release()
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )
})

it("tira os espaços das pontas antes de enviar", async () => {
  const post = holdPost()
  const { dialog, user } = await openForm()

  await user.type(field(dialog, /ID no Keycloak/), "  abc  ")
  await user.type(field(dialog, /^Nome/), " Ana ")
  await user.type(field(dialog, /E-mail/), " ana@example.com {Enter}")

  await waitFor(() => expect(post.posts).toHaveLength(1))
  expect(post.posts[0]).toEqual({
    subject: "abc",
    userName: "Ana",
    userEmail: "ana@example.com",
  })
  post.release()
})
