// A simulação da API (src/mocks) nunca chega ao build de produção. Roda no fim do pnpm build e procura, em dist/, o worker
// do MSW e os textos que só a simulação usa. Saída 1: tem simulação no build, ou o build não existe.
//   node scripts/check-build.mjs [--dist <pasta>] [--marcador <texto>]...

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

export const WORKER = "mockServiceWorker"
export const MARCADORES = [
  WORKER,
  "[MSW]",
  "mock-bff-session",
  "mock-keycloak-session",
  "mock.example",
]
const LIDOS = /\.(?:[cm]?js|html)$/i
const FRONT = resolve(dirname(fileURLToPath(import.meta.url)), "..")

class ErroDoBuild extends Error {
  constructor(mensagem, codigo = 1) {
    super(mensagem)
    this.codigo = codigo
  }
}

const posix = (raiz, arquivo) => relative(raiz, arquivo).replaceAll("\\", "/")

function percorrer(pasta) {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((entrada) =>
    entrada.isDirectory()
      ? percorrer(join(pasta, entrada.name))
      : entrada.isFile()
        ? [join(pasta, entrada.name)]
        : []
  )
}

// Devolve os arquivos do build e, de cada arquivo reprovado, o motivo.
export function conferirBuild(pasta, marcadores = MARCADORES) {
  const arquivos = percorrer(pasta)
  const problemas = []
  for (const arquivo of arquivos) {
    const nome = relative(pasta, arquivo)
    if (nome.includes(WORKER)) {
      problemas.push({ arquivo, motivo: "worker da simulação publicado" })
      continue
    }
    if (!LIDOS.test(nome)) continue
    const texto = readFileSync(arquivo, "utf8")
    const achados = marcadores.filter((marcador) => texto.includes(marcador))
    if (achados.length)
      problemas.push({
        arquivo,
        motivo: `marcador da simulação: ${achados.join(", ")}`,
      })
  }
  return { arquivos: arquivos.length, problemas }
}

export function principal(argumentos = process.argv.slice(2), front = FRONT) {
  let opcoes
  try {
    opcoes = parseArgs({
      args: argumentos,
      options: {
        dist: { type: "string" },
        marcador: { type: "string", multiple: true },
      },
    })
  } catch (erro) {
    throw new ErroDoBuild(
      `${erro.message}\nUso: node scripts/check-build.mjs [--dist <pasta>] [--marcador <texto>]...`,
      2
    )
  }
  const extras = (opcoes.values.marcador ?? []).map((m) => m.trim())
  if (extras.some((m) => !m))
    throw new ErroDoBuild("--marcador precisa de um texto.", 2)
  const pasta = resolve(front, opcoes.values.dist ?? "dist")
  const rotulo = posix(front, pasta) || "."
  if (!existsSync(pasta) || !statSync(pasta).isDirectory())
    throw new ErroDoBuild(
      `${rotulo} não existe: rode o build do front (vite build) antes do check-build.`
    )
  const { arquivos, problemas } = conferirBuild(pasta, [
    ...MARCADORES,
    ...extras,
  ])
  if (problemas.length)
    throw new ErroDoBuild(
      [
        `AMB-03 — A simulação nunca chega ao build de produção: ${problemas.length} arquivo(s) de ${rotulo} com a simulação.`,
        ...problemas.map(
          ({ arquivo, motivo }) => `- ${posix(front, arquivo)}: ${motivo}`
        ),
        "O worker não vai para public/, e o código de src/mocks/ só entra no modo simulado (import.meta.env.DEV).",
      ].join("\n")
    )
  return `Build conferido (AMB-03): ${arquivos} arquivos em ${rotulo}, sem o worker nem marcador da simulação.`
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    process.stdout.write(`${principal()}\n`)
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`)
    process.exitCode = erro instanceof ErroDoBuild ? erro.codigo : 1
  }
}
