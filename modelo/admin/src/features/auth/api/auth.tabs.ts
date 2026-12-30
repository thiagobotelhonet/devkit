import { appConfig } from "@/config/app"

const channelName = `${appConfig.storageKey}.auth`
const signedOut = "signed-out"
/* Identifica esta aba no canal: outro canal da mesma aba também recebe o aviso, e só o da própria aba é ignorado. Não
   precisa ser secreto, e o `crypto.randomUUID` não existe fora de contexto seguro. */
const thisTab = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

/* O canal entre as abas do mesmo navegador. Nada fica guardado: a mensagem só
   chega às abas abertas agora (SEG-01). Sem BroadcastChannel, cada aba
   descobre a saída no próximo 401 do BFF (API-16). */
function openChannel() {
  return typeof BroadcastChannel === "undefined"
    ? undefined
    : new BroadcastChannel(channelName)
}

/* Avisa as outras abas que esta saiu (SEG-06). */
export function announceSignOut() {
  const channel = openChannel()
  channel?.postMessage({ type: signedOut, from: thisTab })
  channel?.close()
}

const signInLock = `${channelName}.sign-in`
/* Prazo da trava: uma ida ao login cancelada (Esc, aviso de saída da página) não segura as outras abas para sempre. */
export const signInLockMs = 10_000

/*
 * Uma aba por vez sai para o login. No "Sair", todas as abas vão ao login ao mesmo tempo, com o mesmo cookie de sessão
 * do Keycloak, já encerrada; se os pedidos chegam juntos, o Keycloak abre uma sessão de login para cada um e o
 * navegador guarda o cookie de só uma delas, e a outra aba mostra "O tempo para entrar acabou" (RN-AUT-26). Com a trava
 * (Web Locks), a próxima aba só sai depois de a página desta trocar, com o cookie novo gravado, e entra na mesma
 * sessão de login. Sem a API, sai direto.
 */
export function oneTabAtATime(leave: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks
  if (!locks) return leave()
  return new Promise<void>((resolve, reject) => {
    locks
      .request(signInLock, () => {
        const left = leave()
        left.then(resolve, reject)
        /* A trava fica com esta aba até a página trocar (o navegador a solta) ou até o prazo. */
        return Promise.race([
          left.catch(() => undefined),
          new Promise<void>((done) => setTimeout(done, signInLockMs)),
        ])
      })
      .catch(() => leave().then(resolve, reject))
  })
}

/* Chama `leave` quando outra aba sair. Devolve a função que para de ouvir. */
export function onSignOutInAnotherTab(leave: () => void) {
  const channel = openChannel()
  if (!channel) return () => {}
  channel.onmessage = (event) => {
    const message: unknown = event.data
    /* O texto puro vem de uma aba aberta antes desta versão, que ainda não identifica a aba. */
    if (message === signedOut) leave()
    else if (
      typeof message === "object" &&
      message !== null &&
      "type" in message &&
      message.type === signedOut &&
      "from" in message &&
      message.from !== thisTab
    )
      leave()
  }
  return () => channel.close()
}
