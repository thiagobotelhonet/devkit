import { enderecos } from "./ambiente.ts"

// A caixa de e-mail de teste (Mailpit): recebe tudo o que o sistema e o Keycloak locais mandam.

/** Os e-mails enviados para o endereço, do mais novo para o mais antigo. */
export async function emailsPara(endereco: string) {
  const resposta = await fetch(`${enderecos.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${endereco}`)}`)
  return ((await resposta.json()) as { messages?: { ID: string }[] }).messages ?? []
}

/** Espera o e-mail da senha nova e devolve o link dele. */
export async function linkDaSenhaNova(endereco: string) {
  for (let tentativa = 0; tentativa < 30; tentativa++) {
    const [ultimo] = await emailsPara(endereco)
    if (ultimo) {
      const { Text } = (await (await fetch(`${enderecos.mailpit}/api/v1/message/${ultimo.ID}`)).json()) as { Text: string }
      const link = /https?:\/\/\S+(?:action-token|reset-credentials)\S+/.exec(Text)?.[0]
      if (link) return link
    }
    await new Promise((fim) => setTimeout(fim, 500))
  }
  throw new Error(`Nenhum e-mail com o link chegou para ${endereco} em 15 segundos.`)
}
