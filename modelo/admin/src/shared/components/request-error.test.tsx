import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HTTPError } from "ky"
import { expect, it, vi } from "vitest"
import { RequestError } from "@/shared/components/request-error"

it("mostra o erro traduzido num alerta", () => {
  render(<RequestError error={new TypeError("Failed to fetch")} kind="read" />)

  const alert = screen.getByRole("alert")
  expect(alert).toHaveTextContent("Algo deu errado")
  expect(alert).toHaveTextContent(
    "Não foi possível conectar ao servidor. Verifique sua conexão."
  )
  expect(alert).not.toHaveTextContent("Failed to fetch")
  expect(
    screen.queryByRole("button", { name: "Tentar novamente" })
  ).not.toBeInTheDocument()
})

it("oferece nova tentativa quando recebe onRetry", async () => {
  const onRetry = vi.fn()
  render(
    <RequestError error={new Error("boom")} kind="read" onRetry={onRetry} />
  )

  await userEvent.click(
    screen.getByRole("button", { name: "Tentar novamente" })
  )

  expect(onRetry).toHaveBeenCalledTimes(1)
})

function httpError(status: number, headers?: HeadersInit) {
  const request = new Request("http://app.test/api/v1/identity/users")
  return new HTTPError(
    new Response(null, { status, headers }),
    request,
    {} as never
  )
}

it.each([
  ["read", "Tente de novo em instantes. Se continuar, fale com o suporte."],
  ["action", "Não foi possível concluir a ação. Tente de novo em instantes."],
] as const)("na falha do servidor, usa a mensagem de %s", (kind, text) => {
  render(<RequestError error={httpError(502)} kind={kind} />)

  expect(screen.getByRole("alert")).toHaveTextContent(text)
  expect(screen.getByRole("alert")).not.toHaveTextContent("Verifique")
})

// RN-AUT-22: a página já está saindo para o login; nenhuma mensagem aparece.
it("com a sessão terminada, não desenha nada", () => {
  const { container } = render(
    <RequestError
      error={httpError(401, { "x-login-required": "true" })}
      kind="action"
    />
  )

  expect(container).toBeEmptyDOMElement()
})
