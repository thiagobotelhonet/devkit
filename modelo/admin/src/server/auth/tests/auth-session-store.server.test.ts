import { afterEach, describe, expect, it, vi } from "vitest"
import {
  type AuthSession,
  type AuthStoreMaps,
  createInMemorySessionStore,
  emptyAuthStoreMaps,
  inMemorySessionStore,
} from "../auth-session-store.server"

const attemptInput = {
  state: "estado",
  nonce: "nonce",
  codeVerifier: "verificador",
  returnTo: "/pedidos",
  origin: "203.0.113.7",
}

function sessionInput(subject: string): Omit<AuthSession, "id"> {
  return {
    subject,
    name: undefined,
    email: undefined,
    accessToken: "token",
    accessTokenExpiresAt: Date.now() + 60_000,
    refreshToken: undefined,
    expiresAt: Date.now() + 60_000,
  }
}

/** Um store com mapas próprios e limites pequenos, para o teste ver o teto. */
function smallStore(limits: Parameters<typeof createInMemorySessionStore>[1]) {
  const maps: AuthStoreMaps = emptyAuthStoreMaps()
  return { maps, store: createInMemorySessionStore(maps, limits) }
}

describe("refreshOnce", () => {
  it("duas renovações da mesma sessão ao mesmo tempo viram uma só", async () => {
    let refreshes = 0
    let finish = () => {}
    const refresh = () => {
      refreshes++
      return new Promise<undefined>((resolve) => {
        finish = () => resolve(undefined)
      })
    }

    const first = inMemorySessionStore.refreshOnce("sessao-1", refresh)
    const second = inMemorySessionStore.refreshOnce("sessao-1", refresh)
    finish()
    await Promise.all([first, second])

    expect(refreshes).toBe(1)
  })
})

describe("takeLoginAttempt", () => {
  it("aceita a volta do Keycloak uma vez só", async () => {
    const attempt = await inMemorySessionStore.saveLoginAttempt(attemptInput)

    expect(
      await inMemorySessionStore.takeLoginAttempt(attempt.id)
    ).toMatchObject({ state: "estado" })
    expect(
      await inMemorySessionStore.takeLoginAttempt(attempt.id)
    ).toBeUndefined()
  })

  it("a tentativa consumida libera a vaga da origem", async () => {
    const { maps, store } = smallStore({ loginAttemptsPerOrigin: 2 })
    const first = await store.saveLoginAttempt(attemptInput)
    await store.takeLoginAttempt(first.id)

    await store.saveLoginAttempt(attemptInput)
    const third = await store.saveLoginAttempt(attemptInput)

    expect(maps.attempts.size).toBe(2)
    expect(maps.attemptsByOrigin.get(attemptInput.origin)?.size).toBe(2)
    expect(await store.takeLoginAttempt(third.id)).toBeDefined()
  })
})

describe("saveLoginAttempt", () => {
  afterEach(() => vi.useRealTimers())

  it("no teto, a tentativa nova descarta a mais antiga e o mapa não passa do teto", async () => {
    const { maps, store } = smallStore({ loginAttempts: 3 })
    const saveFrom = (origin: string) =>
      store.saveLoginAttempt({ ...attemptInput, origin })

    const first = await saveFrom("198.51.100.1")
    await saveFrom("198.51.100.2")
    await saveFrom("198.51.100.3")
    const newest = await saveFrom("198.51.100.4")

    expect(maps.attempts.size).toBe(3)
    expect(maps.attemptsByOrigin.has("198.51.100.1")).toBe(false)
    expect(await store.takeLoginAttempt(first.id)).toBeUndefined()
    expect(await store.takeLoginAttempt(newest.id)).toMatchObject({
      state: "estado",
    })
  })

  it("a origem no teto dela descarta a própria tentativa mais antiga, e não a de outra origem", async () => {
    const { maps, store } = smallStore({ loginAttemptsPerOrigin: 2 })
    const other = await store.saveLoginAttempt({
      ...attemptInput,
      origin: "198.51.100.9",
    })
    const oldest = await store.saveLoginAttempt(attemptInput)
    await store.saveLoginAttempt(attemptInput)
    await store.saveLoginAttempt(attemptInput)

    expect(maps.attemptsByOrigin.get(attemptInput.origin)?.size).toBe(2)
    expect(await store.takeLoginAttempt(oldest.id)).toBeUndefined()
    expect(await store.takeLoginAttempt(other.id)).toBeDefined()
  })

  it("tira as tentativas vencidas e mantém as válidas", async () => {
    const { maps, store } = smallStore({})
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-13T10:00:00Z"))
    const expired = await store.saveLoginAttempt(attemptInput)
    vi.setSystemTime(new Date("2026-11-13T10:05:00Z"))
    const valid = await store.saveLoginAttempt(attemptInput)

    vi.setSystemTime(new Date("2026-11-13T10:11:00Z"))
    const newest = await store.saveLoginAttempt(attemptInput)

    expect([...maps.attempts.keys()]).toEqual([valid.id, newest.id])
    expect([...(maps.attemptsByOrigin.get(attemptInput.origin) ?? [])]).toEqual(
      [valid.id, newest.id]
    )
    expect(maps.attempts.has(expired.id)).toBe(false)
  })
})

describe("createSession", () => {
  it("a conta no teto dela encerra a própria sessão mais antiga, e não a de outra conta", async () => {
    const { maps, store } = smallStore({ sessionsPerSubject: 2 })
    const other = await store.createSession(sessionInput("conta-b"))
    const oldest = await store.createSession(sessionInput("conta-a"))
    await store.createSession(sessionInput("conta-a"))
    await store.createSession(sessionInput("conta-a"))

    expect(maps.sessionsBySubject.get("conta-a")?.size).toBe(2)
    expect(await store.findSession(oldest.id)).toBeUndefined()
    expect(await store.findSession(other.id)).toBeDefined()
  })

  it("no teto, a sessão nova encerra a mais antiga e o mapa não passa do teto", async () => {
    const { maps, store } = smallStore({ sessions: 2 })
    const first = await store.createSession(sessionInput("conta-a"))
    await store.createSession(sessionInput("conta-b"))
    const newest = await store.createSession(sessionInput("conta-c"))

    expect(maps.sessions.size).toBe(2)
    expect(maps.sessionsBySubject.has("conta-a")).toBe(false)
    expect(await store.findSession(first.id)).toBeUndefined()
    expect(await store.findSession(newest.id)).toBeDefined()
  })

  it("no teto, sai a sessão renovada há mais tempo, e não a criada primeiro", async () => {
    const { store } = smallStore({ sessions: 2 })
    const inUse = await store.createSession(sessionInput("conta-a"))
    const idle = await store.createSession(sessionInput("conta-b"))
    await store.saveSession({ ...inUse, accessToken: "renovado" })

    await store.createSession(sessionInput("conta-c"))

    expect(await store.findSession(inUse.id)).toMatchObject({
      accessToken: "renovado",
    })
    expect(await store.findSession(idle.id)).toBeUndefined()
  })

  it("no teto da conta, também sai a sessão dela renovada há mais tempo", async () => {
    const { store } = smallStore({ sessionsPerSubject: 2 })
    const inUse = await store.createSession(sessionInput("conta-a"))
    const idle = await store.createSession(sessionInput("conta-a"))
    await store.saveSession({ ...inUse, accessToken: "renovado" })

    await store.createSession(sessionInput("conta-a"))

    expect(await store.findSession(inUse.id)).toBeDefined()
    expect(await store.findSession(idle.id)).toBeUndefined()
  })

  it("a sessão encerrada ou vencida libera a vaga da conta", async () => {
    const { maps, store } = smallStore({ sessionsPerSubject: 2 })
    const ended = await store.createSession(sessionInput("conta-a"))
    const expired = await store.createSession({
      ...sessionInput("conta-a"),
      expiresAt: Date.now() - 1,
    })
    await store.deleteSession(ended.id)
    await store.findSession(expired.id)

    expect(maps.sessionsBySubject.has("conta-a")).toBe(false)
  })
})
