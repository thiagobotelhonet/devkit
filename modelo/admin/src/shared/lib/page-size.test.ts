import { describe, expect, it } from "vitest"
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  MIN_PAGE_SIZE,
  PAGE_SIZES,
  pageParam,
  pageSizeParam,
} from "@/shared/lib/page-size"

describe("pageSizeParam", () => {
  it.each([undefined, "abc", 0, 5, 9, 10.5, 101])(
    "volta para 20 com o tamanho %s",
    (porPagina) => {
      expect(pageSizeParam().parse(porPagina)).toBe(20)
    }
  )

  it.each([10, 50, 100])("aceita o tamanho %s", (porPagina) => {
    expect(pageSizeParam().parse(porPagina)).toBe(porPagina)
  })

  it("o seletor fica entre o mínimo e o máximo e oferece o padrão", () => {
    expect(Math.min(...PAGE_SIZES)).toBe(MIN_PAGE_SIZE)
    expect(Math.max(...PAGE_SIZES)).toBeLessThanOrEqual(MAX_PAGE_SIZE)
    expect(PAGE_SIZES).toContain(DEFAULT_PAGE_SIZE)
  })
})

describe("pageParam", () => {
  it.each([undefined, "2", 0, -1, 1.5, 2_147_483_648, 3_000_000_000])(
    "volta para 1 com %s",
    (pagina) => {
      expect(pageParam().parse(pagina)).toBe(1)
    }
  )

  it("aceita a página pedida", () => {
    expect(pageParam().parse(3)).toBe(3)
  })

  it("aceita até o maior int32, o que a API lê como página", () => {
    expect(pageParam().parse(21_474_837)).toBe(21_474_837)
    expect(pageParam().parse(MAX_PAGE)).toBe(MAX_PAGE)
    expect(MAX_PAGE).toBe(2 ** 31 - 1)
  })
})
