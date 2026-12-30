import { storeSessionsWith } from "./auth-flow.server"
import { inMemorySessionStore } from "./auth-session-store.server"

/**
 * O único lugar que nomeia o store com que este servidor roda. Importar este
 * módulo o instala, então toda entrada do fluxo de login o importa primeiro.
 * Um store compartilhado (Redis) troca a linha abaixo e mais nada.
 */
storeSessionsWith(inMemorySessionStore)
