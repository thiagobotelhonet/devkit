/* O que recebe o valor; um botão ao lado do rótulo (a ajuda) não conta. */
const valueControlSelector = [
  'input:not([type="hidden"]):not([aria-hidden="true"]):not([tabindex="-1"])',
  'textarea:not([aria-hidden="true"])',
  '[role="combobox"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="radio"]',
].join(", ")

/* O primeiro controle com erro na ordem da tela, de cima para baixo, e não na
   ordem do esquema (FRM-09). O campo com erro diz isso por `aria-invalid` no
   controle ou por `data-invalid` no `Field` em volta (FRM-10). */
function firstInvalidControl(formElement: HTMLFormElement) {
  return [
    ...formElement.querySelectorAll<HTMLElement>(
      '[aria-invalid="true"], [data-slot="field"][data-invalid="true"]'
    ),
  ]
    .map((element) =>
      element.matches('[data-slot="field"]')
        ? (element.querySelector<HTMLElement>(valueControlSelector) ?? null)
        : element
    )
    .find(
      (element): element is HTMLElement =>
        element !== null && element.closest("[hidden], [inert]") === null
    )
}

/* Rola até o primeiro campo com erro e põe o cursor nele (FRM-09). Vai no
   `onSubmitInvalid` do formulário. Espera dois quadros: os campos só marcam o
   erro quando renderizam de novo. O campo fica no meio da tela, longe do
   cabeçalho fixo; quem pediu menos animação no sistema não vê a rolagem
   suave. */
export function focusFirstInvalidField() {
  /* Lido agora: o foco muda quando o campo o recebe. */
  focusInvalidFieldIn(document.activeElement?.closest("form"))
}

/* O mesmo, para a recusa que chega da API: até lá o foco pode ter saído do formulário, então ele vem dito. */
export function focusInvalidFieldIn(formElement?: HTMLFormElement | null) {
  if (!formElement) return
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const control = firstInvalidControl(formElement)
      if (!control) return
      const still = window.matchMedia?.("(prefers-reduced-motion: reduce)")
      const target =
        control.closest<HTMLElement>('[data-slot="field"]') ?? control
      target.scrollIntoView?.({
        behavior: still?.matches ? "auto" : "smooth",
        block: "center",
      })
      control.focus({ preventScroll: true })
    })
  )
}
