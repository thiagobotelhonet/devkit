import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import { describe, expect, it } from "vitest"
import type { KcContext } from "../KcContext"
import KcPage from "../KcPage"
import { getKcContextMock } from "../login-dev-context"
import { fieldErrors } from "../login-dev-errors"
import { restorePageFromCache, watchFormSubmits } from "./login.fixtures"

type UpdateOverrides = DeepPartial<
  Extract<KcContext, { pageId: "login-update-password.ftl" }>
>

async function renderUpdate(overrides: UpdateOverrides = {}) {
  const user = userEvent.setup()
  render(
    <KcPage
      kcContext={getKcContextMock({
        pageId: "login-update-password.ftl",
        overrides,
      })}
    />
  )
  await screen.findByRole("heading", { name: "Crie uma senha nova" })
  return user
}

function newPassword() {
  return screen.getByLabelText(/^Senha nova/) as HTMLInputElement
}

function confirmation() {
  return screen.getByLabelText(/^Repita a senha nova/) as HTMLInputElement
}

describe("criar a senha (RN-AUT-11, RN-AUT-16, RN-AUT-27)", () => {
  it("'Sair dos outros dispositivos' já vem marcado e vai no envio", async () => {
    const user = await renderUpdate()
    const submits = watchFormSubmits()

    expect(
      screen.getByRole("checkbox", { name: "Sair dos outros dispositivos" })
    ).toBeChecked()
    await user.type(newPassword(), "cafe com pao de queijo")
    await user.type(confirmation(), "cafe com pao de queijo")
    await user.click(screen.getByRole("button", { name: "Salvar senha" }))

    const submit = submits.at(-1)
    expect(submit?.wasPrevented).toBe(false)
    expect(submit?.data.get("password-new")).toBe("cafe com pao de queijo")
    expect(submit?.data.get("password-confirm")).toBe("cafe com pao de queijo")
    expect(submit?.data.get("logout-sessions")).toBe("on")
  })

  it("'Cancelar' envia uma vez só, sem anunciar que está salvando", async () => {
    const user = await renderUpdate({ isAppInitiatedAction: true })
    const submits = watchFormSubmits()
    const cancel = screen.getByRole("button", { name: "Cancelar" })

    await user.click(cancel)
    await user.click(cancel)

    // Sem o atributo disabled, que tiraria o cancel-aia do envio.
    expect(cancel).toHaveAttribute("aria-disabled", "true")
    const sent = submits.filter((submit) => !submit.wasPrevented)
    expect(sent).toHaveLength(1)
    expect(sent[0]?.data.get("cancel-aia")).toBe("true")
    expect(screen.getByRole("button", { name: "Salvar senha" })).toBeDisabled()
    expect(screen.queryByText("Salvando…")).not.toBeInTheDocument()
  })

  it("'Salvar senha' desabilita os botões e anuncia que está salvando", async () => {
    const user = await renderUpdate({ isAppInitiatedAction: true })
    watchFormSubmits()

    await user.type(newPassword(), "cafe com pao de queijo")
    await user.type(confirmation(), "cafe com pao de queijo")
    await user.click(screen.getByRole("button", { name: "Salvar senha" }))

    expect(screen.getByRole("button", { name: "Salvando…" })).toBeDisabled()
  })

  it("'Salvar senha' e depois 'Cancelar': só o envio que salva sai", async () => {
    const user = await renderUpdate({ isAppInitiatedAction: true })
    const submits = watchFormSubmits()

    await user.type(newPassword(), "cafe com pao de queijo")
    await user.type(confirmation(), "cafe com pao de queijo")
    await user.click(screen.getByRole("button", { name: "Salvar senha" }))
    await user.click(screen.getByRole("button", { name: "Cancelar" }))

    const sent = submits.filter((submit) => !submit.wasPrevented)
    expect(sent).toHaveLength(1)
    expect(sent[0]?.data.get("password-new")).toBe("cafe com pao de queijo")
    expect(sent[0]?.data.get("cancel-aia")).toBeNull()
  })

  it("a página que volta pelo botão do navegador aceita um envio novo", async () => {
    const user = await renderUpdate({ isAppInitiatedAction: true })
    const submits = watchFormSubmits()

    await user.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(screen.getByRole("button", { name: "Salvar senha" })).toBeDisabled()
    restorePageFromCache()
    expect(
      screen.getByRole("button", { name: "Cancelar" })
    ).not.toHaveAttribute("aria-disabled")
    await user.type(newPassword(), "cafe com pao de queijo")
    await user.type(confirmation(), "cafe com pao de queijo")
    await user.click(screen.getByRole("button", { name: "Salvar senha" }))

    const sent = submits.filter((submit) => !submit.wasPrevented)
    expect(sent).toHaveLength(2)
    expect(sent[1]?.data.get("password-new")).toBe("cafe com pao de queijo")
    expect(sent[1]?.data.get("cancel-aia")).toBeNull()
    expect(screen.getByRole("button", { name: "Salvando…" })).toBeDisabled()
  })

  it.each([
    "Use pelo menos 12 caracteres.",
    "Use no máximo 64 caracteres.",
    "A senha não pode ser o seu e-mail.",
    "Use uma senha diferente das 3 últimas.",
  ])("a recusa da política fica no campo da senha nova: %s", async (text) => {
    await renderUpdate({ messagesPerField: fieldErrors({ password: text }) })

    expect(newPassword()).toHaveAttribute("aria-invalid", "true")
    expect(newPassword()).toHaveAccessibleDescription(text)
  })

  it("a confirmação diferente fica no campo da confirmação", async () => {
    await renderUpdate({
      messagesPerField: fieldErrors({
        "password-confirm": "As senhas não coincidem.",
      }),
    })

    expect(confirmation()).toHaveAccessibleDescription(
      "As senhas não coincidem."
    )
  })

  it("não oferece cadastrar outro aplicativo", async () => {
    await renderUpdate()

    expect(screen.getAllByRole("checkbox")).toHaveLength(1)
    expect(document.body.textContent).not.toMatch(/aplicativo|autenticador/i)
  })

  it("esconde o aviso 'Você precisa mudar sua senha.', e mostra os outros", async () => {
    await renderUpdate({
      message: { type: "warning", summary: "Você precisa mudar sua senha." },
    })
    expect(
      screen.queryByText("Você precisa mudar sua senha.")
    ).not.toBeInTheDocument()
  })

  it("mostra outro aviso do Keycloak", async () => {
    await renderUpdate({
      message: { type: "warning", summary: "Confirme a senha antes de sair." },
    })
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Confirme a senha antes de sair."
    )
  })
})
