import { afterEach, describe, expect, it, vi } from "vitest"
import { appConfig } from "@/config/app"
import {
  announceSignOut,
  oneTabAtATime,
  onSignOutInAnotherTab,
  signInLockMs,
} from "../api/auth.tabs"

const channelName = `${appConfig.storageKey}.auth`

// A aba ignora só o próprio aviso. Se ela
// continuar aberta depois de sair (a ida ao login cancelada), a saída de outra
// aba ainda a alcança (SEG-06).
it("ignora o próprio aviso, mas não o de outra aba que sai depois", async () => {
  const leave = vi.fn()
  const stop = onSignOutInAnotherTab(leave)

  announceSignOut()
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(leave).not.toHaveBeenCalled()

  const otherTab = new BroadcastChannel(channelName)
  otherTab.postMessage({ type: "signed-out", from: "outra-aba" })
  otherTab.close()
  await vi.waitFor(() => expect(leave).toHaveBeenCalledTimes(1))
  stop()
})

it("entende o aviso em texto puro de uma aba aberta numa versão anterior", async () => {
  const leave = vi.fn()
  const stop = onSignOutInAnotherTab(leave)
  const oldTab = new BroadcastChannel(channelName)
  oldTab.postMessage("signed-out")
  oldTab.close()

  await vi.waitFor(() => expect(leave).toHaveBeenCalledTimes(1))
  stop()
})

/* Uma LockManager mínima: os pedidos com o mesmo nome rodam um depois do outro. */
function fakeLocks() {
  let queue: Promise<unknown> = Promise.resolve()
  return {
    request(_name: string, callback: () => Promise<unknown>) {
      const run = queue.then(() => callback())
      queue = run.catch(() => undefined)
      return run
    },
  }
}

function withLocks(locks: ReturnType<typeof fakeLocks> | undefined) {
  Object.defineProperty(navigator, "locks", {
    value: locks,
    configurable: true,
  })
}

// Teste de ponta a ponta do modelo (RN-AUT-26): as duas abas iam ao Keycloak no
// mesmo milissegundo, e a segunda mostrava "O tempo para entrar acabou".
describe("uma aba por vez sai para o login", () => {
  afterEach(() => {
    withLocks(undefined)
    vi.useRealTimers()
  })

  it("a segunda aba só sai quando a primeira solta a trava", async () => {
    vi.useFakeTimers()
    withLocks(fakeLocks())
    const first = vi.fn(() => new Promise<void>(() => {}))
    const second = vi.fn(() => new Promise<void>(() => {}))

    void oneTabAtATime(first)
    void oneTabAtATime(second)
    await vi.advanceTimersByTimeAsync(0)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()

    /* A página da primeira não trocou (ida cancelada): a trava se solta no prazo. */
    await vi.advanceTimersByTimeAsync(signInLockMs)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("a ida que falha solta a trava na hora e devolve o erro", async () => {
    withLocks(fakeLocks())
    const failure = new Error("sem navegação")
    const second = vi.fn(() => Promise.resolve())

    await expect(oneTabAtATime(() => Promise.reject(failure))).rejects.toBe(
      failure
    )
    await oneTabAtATime(second)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("sem a Web Locks, sai direto", async () => {
    withLocks(undefined)
    const leave = vi.fn(() => Promise.resolve())
    await oneTabAtATime(leave)
    expect(leave).toHaveBeenCalledTimes(1)
  })
})
