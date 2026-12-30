import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { localAddresses, parseEnv, readLocalPorts } from "../../scripts/lib/ports.mjs"

const raiz = resolve(import.meta.dirname, "..", "..")

/** Os endereços do ambiente local, nas portas do .env da raiz. */
export const enderecos = localAddresses(readLocalPorts())

/** Uma variável do .env da raiz. A senha vai direto para o formulário: não a escreva em log nem em imagem. */
export function doEnv(nome: string) {
  const valor = parseEnv(readFileSync(resolve(raiz, ".env"), "utf8"))[nome]
  if (!valor) throw new Error(`${nome} não está no .env: rode node scripts/ambiente.mjs subir.`)
  return valor
}
