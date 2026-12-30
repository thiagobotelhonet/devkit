import { vi } from "vitest"

/* O DOM de teste não calcula layout, e uma lista virtual não desenha linha
   numa lista sem altura. Cada linha ganha 32px e a lista 288px, as medidas da
   tela. A lista virtual lê a linha pelo offsetHeight e a lista pelo
   clientHeight, então os dois são definidos. */
export function mockVirtualListLayout() {
  for (const property of ["offsetHeight", "clientHeight"] as const) {
    vi.spyOn(HTMLElement.prototype, property, "get").mockImplementation(
      function (this: HTMLElement) {
        return this.getAttribute("role") === "option" ? 32 : 288
      }
    )
  }
}
