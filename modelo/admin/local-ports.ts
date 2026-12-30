import { existsSync } from "node:fs"

/** As portas do ambiente local no host, pelo nome (`FRONT_PORT`, `API_PORT`...). */
export type LocalPorts = Readonly<Record<string, number>>

/**
 * As portas do ambiente local: as do `.env` da raiz do repositório e, sem ele,
 * as do bloco do projeto em `scripts/lib/ports.mjs`, a fonte única. Leem porta
 * só o servidor de desenvolvimento, o preview e os testes de navegador; o build
 * não lê, e a imagem do front, construída só com `admin/`, não tem o arquivo.
 */
export async function localPorts(): Promise<LocalPorts> {
  const lib = new URL("../scripts/lib/ports.mjs", import.meta.url)
  if (!existsSync(lib)) {
    throw new Error(
      `Faltam as portas do ambiente local (${lib.pathname}): rode a partir do repositório inteiro.`
    )
  }
  const { readLocalPorts } = await import(lib.href)
  return readLocalPorts()
}
