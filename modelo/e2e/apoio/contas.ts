import { type APIRequestContext, request } from "@playwright/test"
import { resolve } from "node:path"
import { doEnv, enderecos } from "./ambiente.ts"

// Contas de teste no Keycloak local. Cada teste cria a sua, com e-mail único: assim eles rodam juntos sem se atrapalhar.
// A conta developer é de todos: nenhum teste a bloqueia, desativa ou troca a senha dela.

let sessao: Promise<string> | undefined

/** Entra uma vez no console de administração do Keycloak local. A senha vai só no corpo do pedido. */
async function token() {
  const resposta = await fetch(`${enderecos.keycloak}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "password", client_id: "admin-cli", username: "bootstrap-admin", password: doEnv("KEYCLOAK_ADMIN_PASSWORD") }),
  })
  if (!resposta.ok) throw new Error(`O Keycloak local recusou a administração: ${resposta.status}.`)
  return ((await resposta.json()) as { access_token: string }).access_token
}

async function keycloak<T>(caminho: string, corpo?: object, repetir = true): Promise<T> {
  sessao ??= token()
  const resposta = await fetch(`${enderecos.keycloak}/admin/realms/devkit-produto/${caminho}`, {
    method: corpo ? "POST" : "GET",
    headers: { authorization: `Bearer ${await sessao}`, "content-type": "application/json" },
    body: corpo && JSON.stringify(corpo),
  })
  // O acesso dura um minuto: vencido, entra de novo e repete.
  if (resposta.status === 401 && repetir) {
    sessao = undefined
    return keycloak(caminho, corpo, false)
  }
  if (!resposta.ok) throw new Error(`Keycloak local, ${caminho}: ${resposta.status}.`)
  return (await resposta.json()) as T
}

export type Conta = { id: string; email: string; senha: string; nome: string }

/** Cria uma conta que já pode entrar. `perfis` são os do sistema, como `Administrator`. */
export async function criarConta(nome: string, { perfis = [] as string[], ativa = true } = {}): Promise<Conta> {
  const apelido = nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, ".")
  const email = `${apelido}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@exemplo.com.br`
  const senha = "cafe com pao de queijo"
  const [primeiro, ...resto] = nome.split(" ")
  const usuario = {
    username: email,
    email,
    emailVerified: true,
    enabled: ativa,
    firstName: primeiro,
    lastName: resto.join(" ") || "Teste",
    requiredActions: [],
    credentials: [{ type: "password", value: senha, temporary: false }],
    clientRoles: perfis.length ? { "devkit-produto-api": perfis } : {},
  }
  const { results } = await keycloak<{ results: { id: string }[] }>("partialImport", { ifResourceExists: "FAIL", users: [usuario] })
  const [criado] = results
  if (!criado) throw new Error(`A conta ${email} não foi criada no Keycloak local.`)
  return { id: criado.id, email, senha, nome }
}

/** A API pelo endereço do front, com a sessão da administradora. O servidor do front recusa escrita sem o Origin dele. */
export async function comoAdministradora<T>(faz: (api: APIRequestContext) => Promise<T>) {
  const api = await request.newContext({
    baseURL: enderecos.front,
    storageState: resolve(import.meta.dirname, "..", ".auth", "administradora.json"),
    extraHTTPHeaders: { Origin: enderecos.front },
  })
  try {
    return await faz(api)
  } finally {
    await api.dispose()
  }
}

/** Vincula a conta ao sistema, como a administradora faz na tela Usuários. */
export async function vincular(conta: Conta) {
  await comoAdministradora(async (api) => {
    const resposta = await api.post("/api/v1/identity/users", { data: { subject: conta.id, userName: conta.nome, userEmail: conta.email } })
    if (!resposta.ok()) throw new Error(`O vínculo de ${conta.email} falhou: ${resposta.status()}.`)
  })
}
