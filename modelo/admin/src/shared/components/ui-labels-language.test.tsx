import { describe, expect, it } from "vitest"

/* Reinstalar pelo `shadcn add` traz de volta os rótulos em inglês sem aviso (CMP-01). */
const sources = import.meta.glob<string>("./ui/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
})

const labelPatterns = [
  /aria-label=\{?"([^"]+)"/g,
  /title=\{?"([^"]+)"/g,
  /className="[^"]*\bsr-only\b[^"]*">([^<{]+)</g,
  /<\w*(?:Title|Description|Label)>([^<{]+)</g,
  /\btext = "([^"]+)"/g,
  /* Texto visível sozinho na linha, como o botão do rodapé do dialog.tsx. */
  /^\s*([A-Z][A-Za-z]*(?: [A-Za-z]+)*)\s*$/gm,
]

const englishWords =
  /\b(the|to|go|close|toggle|more|next|previous|loading|page|pages|dismiss|open|clear|remove|sidebar|breadcrumb|pagination|month|today|displays)\b/i

function labelsOf(source: string) {
  return labelPatterns.flatMap((pattern) =>
    [...source.matchAll(pattern)].map((match) => match[1].trim())
  )
}

describe("os rótulos de src/shared/components/ui", () => {
  it("acha os arquivos e os rótulos traduzidos", () => {
    const labels = Object.values(sources).flatMap(labelsOf)

    expect(Object.keys(sources).length).toBeGreaterThan(0)
    expect(labels).toEqual(
      expect.arrayContaining(["Fechar", "Menu", "Mostra o menu no celular."])
    )
    /* O botão de fechar do DialogContent e o do DialogFooter. */
    expect(
      labelsOf(sources["./ui/dialog.tsx"]).filter((label) => label === "Fechar")
    ).toHaveLength(2)
    /* O texto do SidebarTrigger e o aria-label e o title do SidebarRail. */
    expect(
      labelsOf(sources["./ui/sidebar.tsx"]).filter(
        (label) => label === "Abrir ou fechar o menu"
      )
    ).toHaveLength(3)
  })

  it("não tem rótulo em inglês", () => {
    const english = Object.entries(sources).flatMap(([file, source]) =>
      labelsOf(source)
        .filter((label) => englishWords.test(label))
        .map((label) => `${file}: ${label}`)
    )

    expect(english).toEqual([])
  })
})
