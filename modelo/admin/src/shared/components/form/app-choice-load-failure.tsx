import { RotateCwIcon, TriangleAlertIcon } from "lucide-react"
import { readApiProblem } from "@/shared/api/api-problem"
import { errorMessage } from "@/shared/api/client"
import { Button } from "@/shared/components/ui/button"
import { ComboboxEmpty } from "@/shared/components/ui/combobox"
import { cn } from "@/shared/lib/utils"

/* A parte do resultado de uma consulta que estas peças leem. Escrita à mão, e
   não tirada do TanStack Query, para servir à consulta simples e à paginada e
   para o teste entregar os estados prontos. */
export type ChoiceQueryResult = {
  isPending: boolean
  isError: boolean
  /* Verdadeiro enquanto a lista é pedida de novo, que é o que o botão mostra. */
  isFetching: boolean
  error: unknown
  refetch: () => unknown
}

/* Tentar de novo não muda uma permissão: um 403 fica sem o botão (CMP-12). */
function isDenied(error: unknown) {
  return readApiProblem(error)?.status === 403
}

/* A falha de uma lista de escolha (CMP-12), mostrada **ao lado do campo** e não
   dentro do painel de opções. O painel de um `Select` ou de um `Combobox` é
   uma listbox com teclado próprio: um botão ali só se alcança com o mouse. Ao
   lado do campo, o botão está na ordem de foco da página. */
export function AppChoiceLoadFailure({
  state,
  fieldId,
  className,
}: {
  /* De `choiceListState(query)`, chamado pela tela dona da consulta. */
  state: ChoiceQueryResult
  /* O campo desta falha. O foco volta para ele quando a lista é pedida de
     novo: o botão se desliga e este bloco some quando a lista carrega, e sem
     isto o foco cairia no corpo da página. */
  fieldId?: string
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-sm",
        className
      )}
    >
      <span className="flex items-start gap-2">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" />
        <span>{errorMessage(state.error, "read")}</span>
      </span>
      {!isDenied(state.error) && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={state.isFetching}
          onClick={() => {
            state.refetch()
            if (fieldId) {
              queueMicrotask(() => document.getElementById(fieldId)?.focus())
            }
          }}
        >
          <RotateCwIcon className={cn(state.isFetching && "animate-spin")} />
          Tentar de novo
        </Button>
      )}
    </div>
  )
}

/* O retrato da consulta que estas peças desenham. O TanStack Query só avisa o
   componente das propriedades que ele leu ao renderizar; a lista de um campo de
   escolha mora num painel que só é desenhado aberto, então o `isError` nunca
   seria lido. Chamar isto no corpo da tela dona da consulta lê as propriedades
   a tempo. Passe o resultado adiante, nunca a consulta. */
export function choiceListState(query: ChoiceQueryResult): ChoiceQueryResult {
  return {
    isPending: query.isPending,
    isError: query.isError,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  }
}

/* A frase completa e o botão ficam ao lado do campo; o painel só diz que a
   lista não carregou, para não repetir a mesma coisa ao leitor de tela. */
const panelFailureNote = "A lista não carregou."

/* Pedir de novo vem antes de ter falhado: enquanto a nova tentativa está no
   ar, dizer que a lista não carregou pareceria que o botão não fez nada. */
function panelText(
  state: ChoiceQueryResult,
  loadingText: string,
  emptyText: string
) {
  if (state.isPending || state.isFetching) return loadingText
  if (state.isError) return panelFailureNote
  return emptyText
}

/* O que o painel de um `Combobox` diz enquanto não há opção: carregando,
   falhou ou vazio de verdade. */
export function AppComboboxStatus({
  state,
  loadingText,
  emptyText,
}: {
  state: ChoiceQueryResult
  loadingText: string
  emptyText: string
}) {
  return (
    <ComboboxEmpty className="p-3 text-muted-foreground text-sm">
      {panelText(state, loadingText, emptyText)}
    </ComboboxEmpty>
  )
}

/* O mesmo para um `Select`, que não tem lugar próprio para a lista vazia: o
   `ui/select.tsx` não exporta um, e a CMP-01 proíbe escrevê-lo à mão. Não
   desenha nada quando a lista tem itens, e o que desenha nunca é um
   `SelectItem`, o que impede escolher numa lista que falhou. */
export function AppSelectStatus({
  state,
  loadingText,
  emptyText,
  itemCount,
}: {
  state: ChoiceQueryResult
  loadingText: string
  emptyText: string
  /* Opções que vieram da lista; a que a tela acrescenta não conta. */
  itemCount: number
}) {
  /* Com opções na tela e sem falha não há o que dizer, nem durante uma nova
     busca em segundo plano: "Carregando…" sobre as opções esconderia o que a
     pessoa veio escolher. */
  if (itemCount > 0 && !state.isError) return null
  return (
    <span className="block p-3 text-muted-foreground text-sm">
      {panelText(state, loadingText, emptyText)}
    </span>
  )
}
