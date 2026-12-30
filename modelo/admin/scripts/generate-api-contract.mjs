// Gera os tipos do contrato da API a partir do documento OpenAPI dela (API-11).
// Uso: pnpm api:types. Lê o arquivo que a API exporta
// (../back/artifacts/openapi.json, veja docs/padroes/back.md) ou, com API_OPENAPI_URL,
// o documento da API local no ar.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { register } from "node:module"

register("./typescript-5-hook.mjs", import.meta.url)
const { default: openapiTS, astToString } = await import("openapi-typescript")

const exportedFile = new URL(
  "../../back/artifacts/openapi.json",
  import.meta.url
)
const output = new URL("../src/shared/api/api-contract.gen.ts", import.meta.url)

async function readDocument() {
  const url = process.env.API_OPENAPI_URL
  if (url) {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`${url} respondeu ${response.status}. A API está no ar?`)
    }
    return { document: await response.json(), source: url }
  }
  if (!existsSync(exportedFile)) {
    throw new Error(
      "Não achei back/artifacts/openapi.json. Exporte o contrato a partir da raiz do repositório:\n" +
        'OPENAPI_EXPORT_PATH="$PWD/back/artifacts/openapi.json" dotnet test back/DevkitProduto.slnx --filter "FullyQualifiedName~OpenApiDocumentExportTests"'
    )
  }
  return {
    document: JSON.parse(readFileSync(exportedFile, "utf8")),
    source: "back/artifacts/openapi.json",
  }
}

// O ASP.NET também lê número escrito como texto, então o documento descreve
// todo número como "inteiro ou texto". A API sempre responde com número.
function numbersOnly(node) {
  if (Array.isArray(node)) {
    node.forEach(numbersOnly)
    return
  }
  if (!node || typeof node !== "object") return

  const { type } = node
  if (
    Array.isArray(type) &&
    type.includes("string") &&
    (type.includes("integer") || type.includes("number"))
  ) {
    node.type = type.filter((kind) => kind !== "string")
    delete node.pattern
  }
  Object.values(node).forEach(numbersOnly)
}

const { document, source } = await readDocument()
numbersOnly(document)

const header = `// Gerado por scripts/generate-api-contract.mjs a partir de ${source}.
// Não edite: rode \`pnpm api:types\` (docs/padroes/admin.md, "Contrato da API").

`
writeFileSync(output, header + astToString(await openapiTS(document)))
console.log(`Tipos do contrato gravados em ${output.pathname}`)
