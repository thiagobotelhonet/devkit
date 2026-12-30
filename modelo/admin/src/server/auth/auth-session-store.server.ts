import { randomBytes } from "node:crypto"

export type AuthSession = {
  id: string
  subject: string
  name: string | undefined
  email: string | undefined
  accessToken: string
  accessTokenExpiresAt: number
  refreshToken: string | undefined
  /** Quando o refresh token, e com ele a sessão, deixa de valer. */
  expiresAt: number
}

export type LoginAttempt = {
  id: string
  state: string
  nonce: string
  codeVerifier: string
  returnTo: string
  /** De onde veio o login (`loginAttemptOrigin`), só para a cota por origem. */
  origin: string
  expiresAt: number
}

/**
 * O que o fluxo de login precisa de um store de sessões, para que um store
 * compartilhado substitua o de memória sem mexer no fluxo. Assíncrono de
 * propósito: um store compartilhado fala pela rede.
 *
 * Três cláusulas são comportamento, e toda implementação precisa cumpri-las:
 *
 * 1. `findSession` e `takeLoginAttempt` gravam enquanto leem. A primeira
 *    descarta a sessão vencida quando a encontra; a segunda consome a
 *    tentativa, então o callback de um login é aceito uma vez só.
 * 2. `saveSession` ignora a sessão que não existe mais, para que uma renovação
 *    que termina depois da saída não traga a sessão de volta.
 * 3. `refreshOnce` entrega a todos os chamadores a mesma renovação pendente e a
 *    limpa quando ela termina, inclusive em falha. O Keycloak gira o refresh
 *    token, então duas renovações ao mesmo tempo encerram a sessão.
 *
 * A cláusula 3 vale **por instância**. Com um store compartilhado, duas
 * instâncias ainda têm renovações pendentes separadas; isso exige trava
 * distribuída.
 */
export type AuthSessionStore = {
  saveLoginAttempt: (
    attempt: Omit<LoginAttempt, "id" | "expiresAt">
  ) => Promise<LoginAttempt>
  takeLoginAttempt: (
    id: string | undefined
  ) => Promise<LoginAttempt | undefined>
  createSession: (session: Omit<AuthSession, "id">) => Promise<AuthSession>
  findSession: (id: string | undefined) => Promise<AuthSession | undefined>
  saveSession: (session: AuthSession) => Promise<void>
  deleteSession: (id: string | undefined) => Promise<void>
  refreshOnce: (
    sessionId: string,
    refresh: () => Promise<AuthSession | undefined>
  ) => Promise<AuthSession | undefined>
}

export type AuthStoreMaps = {
  sessions: Map<string, AuthSession>
  /** Ids das sessões de cada conta, da renovada há mais tempo para a mais recente. */
  sessionsBySubject: Map<string, Set<string>>
  attempts: Map<string, LoginAttempt>
  /** Ids das tentativas de cada origem, na ordem em que foram guardadas. */
  attemptsByOrigin: Map<string, Set<string>>
  refreshes: Map<string, Promise<AuthSession | undefined>>
}

/**
 * Tetos do store em memória. O `GET /auth/login` é anônimo, então sem teto uma
 * enxurrada esgotaria a memória do processo, e reiniciar derruba todas as
 * sessões. Em cada teto sai a entrada mais antiga do grupo (nas sessões, a
 * renovada há mais tempo):
 *
 * - `loginAttemptsPerOrigin`: uma origem só derruba as próprias tentativas. 100
 *   cobre um escritório atrás de NAT, já que a tentativa concluída sai na hora.
 * - `loginAttempts`: o teto do processo, para muitas origens ao mesmo tempo.
 * - `sessionsPerSubject`: uma conta com muitos logins encerra as próprias sessões.
 * - `sessions`: o teto do processo; com cerca de 5 KB de tokens cada, uns 50 MB.
 *
 * Quem perde a tentativa volta ao login no callback; quem perde a sessão, na
 * requisição seguinte.
 */
export type AuthStoreLimits = {
  loginAttempts: number
  loginAttemptsPerOrigin: number
  sessions: number
  sessionsPerSubject: number
}

export const defaultAuthStoreLimits: AuthStoreLimits = {
  loginAttempts: 10_000,
  loginAttemptsPerOrigin: 100,
  sessions: 10_000,
  sessionsPerSubject: 20,
}

const loginAttemptLifetimeMs = 10 * 60 * 1000

export function emptyAuthStoreMaps(): AuthStoreMaps {
  return {
    sessions: new Map(),
    sessionsBySubject: new Map(),
    attempts: new Map(),
    attemptsByOrigin: new Map(),
    refreshes: new Map(),
  }
}

function newId() {
  return randomBytes(32).toString("base64url")
}

function addToGroup(groups: Map<string, Set<string>>, key: string, id: string) {
  const group = groups.get(key)
  if (group) group.add(id)
  else groups.set(key, new Set([id]))
}

function removeFromGroup(
  groups: Map<string, Set<string>>,
  key: string,
  id: string
) {
  const group = groups.get(key)
  if (!group) return
  group.delete(id)
  if (group.size === 0) groups.delete(key)
}

function oldestOf(ids: Iterable<string>) {
  for (const id of ids) return id
  return undefined
}

/** Um store em memória sobre os mapas dados, com os tetos dados. */
export function createInMemorySessionStore(
  maps: AuthStoreMaps,
  limits: Partial<AuthStoreLimits> = {}
): AuthSessionStore {
  const max = { ...defaultAuthStoreLimits, ...limits }

  function dropAttempt(id: string) {
    const attempt = maps.attempts.get(id)
    if (!attempt) return
    maps.attempts.delete(id)
    removeFromGroup(maps.attemptsByOrigin, attempt.origin, id)
  }

  function dropSession(id: string) {
    const session = maps.sessions.get(id)
    if (!session) return
    maps.sessions.delete(id)
    removeFromGroup(maps.sessionsBySubject, session.subject, id)
  }

  /**
   * A validade da tentativa é fixa e um `Map` mantém a ordem de inserção, então
   * as vencidas vêm primeiro: a limpeza para na primeira ainda válida.
   */
  function removeExpiredAttempts(now: number) {
    for (const [id, attempt] of maps.attempts) {
      if (attempt.expiresAt > now) break
      dropAttempt(id)
    }
  }

  /**
   * A validade de uma sessão muda a cada renovação, então isto percorre o mapa
   * inteiro. Só roda quando uma sessão é criada, o que exige um login concluído.
   */
  function removeExpiredSessions(now: number) {
    for (const [id, session] of maps.sessions) {
      if (session.expiresAt <= now) dropSession(id)
    }
  }

  return {
    async saveLoginAttempt(attempt) {
      const now = Date.now()
      removeExpiredAttempts(now)

      const fromOrigin = maps.attemptsByOrigin.get(attempt.origin)
      if (fromOrigin && fromOrigin.size >= max.loginAttemptsPerOrigin) {
        const oldest = oldestOf(fromOrigin)
        if (oldest !== undefined) dropAttempt(oldest)
      }
      if (maps.attempts.size >= max.loginAttempts) {
        const oldest = oldestOf(maps.attempts.keys())
        if (oldest !== undefined) dropAttempt(oldest)
      }

      const saved = {
        ...attempt,
        id: newId(),
        expiresAt: now + loginAttemptLifetimeMs,
      }
      maps.attempts.set(saved.id, saved)
      addToGroup(maps.attemptsByOrigin, saved.origin, saved.id)
      return saved
    },

    async takeLoginAttempt(id) {
      if (!id) return undefined

      const attempt = maps.attempts.get(id)
      dropAttempt(id)
      return attempt && attempt.expiresAt > Date.now() ? attempt : undefined
    },

    async createSession(session) {
      const now = Date.now()
      removeExpiredAttempts(now)
      removeExpiredSessions(now)

      const ofSubject = maps.sessionsBySubject.get(session.subject)
      if (ofSubject && ofSubject.size >= max.sessionsPerSubject) {
        const oldest = oldestOf(ofSubject)
        if (oldest !== undefined) dropSession(oldest)
      }
      if (maps.sessions.size >= max.sessions) {
        const oldest = oldestOf(maps.sessions.keys())
        if (oldest !== undefined) dropSession(oldest)
      }

      const created = { ...session, id: newId() }
      maps.sessions.set(created.id, created)
      addToGroup(maps.sessionsBySubject, created.subject, created.id)
      return created
    },

    async findSession(id) {
      if (!id) return undefined

      const session = maps.sessions.get(id)
      if (session && session.expiresAt > Date.now()) return session

      dropSession(id)
      return undefined
    },

    async saveSession(session) {
      const stored = maps.sessions.get(session.id)
      if (!stored) return

      // Sai e entra de novo para ir ao fim da ordem: nos tetos, a sessão que
      // sai é a renovada há mais tempo.
      dropSession(session.id)
      maps.sessions.set(session.id, session)
      addToGroup(maps.sessionsBySubject, session.subject, session.id)
    },

    async deleteSession(id) {
      if (id) dropSession(id)
    },

    refreshOnce(sessionId, refresh) {
      let pending = maps.refreshes.get(sessionId)

      if (!pending) {
        pending = refresh().finally(() => maps.refreshes.delete(sessionId))
        maps.refreshes.set(sessionId, pending)
      }

      return pending
    },
  }
}

/**
 * Em memória, então vale para um processo só. Mora no `globalThis` para que
 * recarregar o módulo no desenvolvimento não tire todo mundo do sistema.
 */
const processGlobals = globalThis as {
  appAuthStore?: Partial<AuthStoreMaps>
}
const processMaps = Object.assign(
  emptyAuthStoreMaps(),
  processGlobals.appAuthStore
)
processGlobals.appAuthStore = processMaps

/** O store com que este servidor roda hoje: um processo, nada compartilhado. */
export const inMemorySessionStore = createInMemorySessionStore(processMaps)
