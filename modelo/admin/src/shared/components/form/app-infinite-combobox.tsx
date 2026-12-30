import {
  type QueryKey,
  type UseInfiniteQueryOptions,
  useInfiniteQuery,
} from "@tanstack/react-query"
import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual"
import {
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/shared/components/ui/combobox"
import { useDebouncedCallback } from "@/shared/hooks/use-debounced-callback"
import {
  AppChoiceLoadFailure,
  AppComboboxStatus,
  choiceListState,
} from "./app-choice-load-failure"

const itemHeightPx = 32
/* Quão perto do fim do que já carregou a próxima página é pedida. */
const nextPageThreshold = 10

type ListVirtualizer = Virtualizer<HTMLDivElement, Element>

/* Busca num cadastro grande demais para carregar de uma vez (FRM-24). A API
   busca, uma página por vez; a lista só desenha as linhas à vista e pede a
   próxima página quando a rolagem chega perto do fim. Nada é buscado até a
   lista abrir. */
export function AppInfiniteCombobox<Item, PageData, Key extends QueryKey>({
  id,
  value,
  onValueChange,
  onBlur,
  choicesQueryOptions,
  itemKey,
  itemLabel,
  itemDetail,
  placeholder,
  emptyText,
  required,
  className,
  showClear,
  "aria-invalid": ariaInvalid,
}: {
  id: string
  value: Item | null
  onValueChange: (next: Item | null) => void
  onBlur?: () => void
  /* A consulta paginada do módulo para um texto de busca, achatada em itens. */
  choicesQueryOptions: (
    search: string
  ) => UseInfiniteQueryOptions<PageData, Error, Item[], Key, number>
  itemKey: (item: Item) => string
  itemLabel: (item: Item) => string
  /* Uma segunda linha, menor, embaixo do nome, para separar itens parecidos. */
  itemDetail?: (item: Item) => string
  placeholder: string
  emptyText: string
  required?: boolean
  className?: string
  /* Botão que esvazia a escolha, para o filtro em que vazio quer dizer "todos". */
  showClear?: boolean
  "aria-invalid"?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  /* Uma busca digitada logo antes de a lista fechar chega atrasada: é
     descartada. */
  const searchLater = useDebouncedCallback((text: string) => {
    if (isOpen) setSearch(text)
  })
  const virtualizerRef = useRef<ListVirtualizer | null>(null)

  /* A falha do termo que falhou, guardada fora da consulta. Fechar a lista
     zera a busca, e a consulta da busca vazia pode já ter carregado: lendo só
     a consulta do momento, o aviso e o botão dele sumiriam no instante em que
     o painel fecha, que é o que um clique em "Tentar de novo" faz. */
  const [failure, setFailure] = useState<{
    term: string
    error: unknown
  } | null>(null)
  /* Nova tentativa pedida com o painel fechado. O painel continua fechado de
     propósito: o Base UI marca com `aria-hidden` o que fica fora de uma
     listbox aberta, e o aviso e o botão sairiam da árvore de acessibilidade. */
  const [retrying, setRetrying] = useState(false)

  const choices = useInfiniteQuery({
    ...choicesQueryOptions(search),
    enabled: isOpen || retrying,
  })
  const loaded = choices.data ?? []
  /* Sem busca, o item escolhido fica na lista mesmo fora das páginas
     carregadas, ou o campo perderia o nome dele. A busca mostra só o que acha. */
  const items =
    value &&
    search === "" &&
    !loaded.some((item) => itemKey(item) === itemKey(value))
      ? [...loaded, value]
      : loaded

  /* A próxima página que falhou não é a lista que falhou: as páginas já
     carregadas continuam valendo, e o aviso não toma o lugar delas (CMP-12).
     Lido aqui no corpo, para o campo saber da falha com a lista fechada. */
  const hasFailed = choices.isError && !choices.isFetchNextPageError
  const current = choiceListState(choices)

  useEffect(() => {
    if (hasFailed) {
      setFailure({ term: search, error: current.error })
      setRetrying(false)
    }
  }, [hasFailed, search, current.error])

  /* O aviso sai quando a lista, aberta de novo, carrega o que mostra. Fechar
     não o tira, que é o motivo de guardá-lo fora da consulta. */
  useEffect(() => {
    if (failure && (isOpen || retrying) && !hasFailed && !current.isPending) {
      setFailure(null)
      setRetrying(false)
    }
  }, [failure, isOpen, retrying, hasFailed, current.isPending])

  const listState = {
    ...current,
    isError: failure !== null,
    error: failure?.error ?? current.error,
    /* Pedir de novo carrega a lista como o campo a mostra: o clique no botão
       fechou o painel, e o campo fechado é esvaziado pela biblioteca. */
    refetch: () => {
      setRetrying(true)
      return choices.refetch()
    },
  }

  const field = (
    <Combobox
      open={isOpen}
      virtualized
      items={items}
      filter={null}
      value={value}
      required={required}
      onValueChange={(next: Item | null) => onValueChange(next)}
      itemToStringLabel={itemLabel}
      isItemEqualToValue={(item: Item, selected: Item) =>
        itemKey(item) === itemKey(selected)
      }
      onOpenChange={(open) => {
        setIsOpen(open)
        if (!open) setSearch("")
      }}
      /* Só o que a pessoa digita é busca: o campo também reescreve o texto
         quando um item é escolhido ou a lista fecha. */
      onInputValueChange={(text, { reason }) => {
        if (reason === "input-change") searchLater(text.trim())
        if (reason === "input-clear") searchLater("")
      }}
      onItemHighlighted={(item, { reason, index }) => {
        const virtualizer = virtualizerRef.current
        if (!item || !virtualizer) return
        const isEdge = index === 0 || index === virtualizer.options.count - 1
        if (reason === "none" || (reason === "keyboard" && isEdge)) {
          queueMicrotask(() =>
            virtualizer.scrollToIndex(index, {
              align: index === 0 ? "start" : "end",
            })
          )
        }
      }}
    >
      <ComboboxInput
        id={id}
        className={className}
        placeholder={placeholder}
        showClear={showClear}
        aria-invalid={ariaInvalid}
        onBlur={onBlur}
      />
      <ComboboxContent>
        <AppComboboxStatus
          state={listState}
          loadingText="Carregando…"
          emptyText={emptyText}
        />
        <VirtualList
          items={items}
          itemKey={itemKey}
          itemLabel={itemLabel}
          itemDetail={itemDetail}
          virtualizerRef={virtualizerRef}
          /* A página que falhou não é pedida de novo: a lista fica com o que
             tem até a busca mudar. */
          canLoadMore={
            choices.hasNextPage &&
            !choices.isFetching &&
            !choices.isFetchNextPageError
          }
          onLoadMore={choices.fetchNextPage}
        />
      </ComboboxContent>
    </Combobox>
  )

  /* O aviso fica acima do campo, sempre no mesmo lugar da árvore: alternar
     entre devolver o campo sozinho e embrulhá-lo remontaria o `Combobox`. */
  return (
    <>
      {listState.isError && (
        <AppChoiceLoadFailure
          state={listState}
          fieldId={id}
          className="basis-full"
        />
      )}
      {field}
    </>
  )
}

function VirtualList<Item>({
  items,
  itemKey,
  itemLabel,
  itemDetail,
  virtualizerRef,
  canLoadMore,
  onLoadMore,
}: {
  items: Item[]
  itemKey: (item: Item) => string
  itemLabel: (item: Item) => string
  itemDetail?: (item: Item) => string
  virtualizerRef: RefObject<ListVirtualizer | null>
  canLoadMore: boolean
  onLoadMore: () => unknown
}) {
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null
  )
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => itemHeightPx,
    getItemKey: (index) => itemKey(items[index]),
    overscan: 10,
    paddingStart: 4,
    paddingEnd: 4,
    scrollPaddingStart: 4,
    scrollPaddingEnd: 4,
  })
  useImperativeHandle(virtualizerRef, () => virtualizer)

  const rows = virtualizer.getVirtualItems()
  const lastIndex = rows.at(-1)?.index ?? -1
  useEffect(() => {
    if (!canLoadMore) return
    if (lastIndex >= 0 && lastIndex >= items.length - nextPageThreshold) {
      onLoadMore()
    }
  }, [canLoadMore, lastIndex, items.length, onLoadMore])

  return (
    <ComboboxList ref={setScrollElement} className="p-0">
      {items.length > 0 && (
        <div
          role="presentation"
          className="relative w-full"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {rows.map((row) => {
            const item = items[row.index]
            return (
              <ComboboxItem
                key={row.key}
                index={row.index}
                value={item}
                data-index={row.index}
                ref={virtualizer.measureElement}
                aria-setsize={items.length}
                aria-posinset={row.index + 1}
                className="absolute inset-x-1 top-0 w-auto"
                style={{ transform: `translateY(${row.start}px)` }}
              >
                <span>
                  {itemLabel(item)}
                  {itemDetail && (
                    <span className="block text-muted-foreground text-xs">
                      {itemDetail(item)}
                    </span>
                  )}
                </span>
              </ComboboxItem>
            )
          })}
        </div>
      )}
    </ComboboxList>
  )
}
