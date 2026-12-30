import { cn } from "cn"
import { appConfig } from "@/config/app"

/**
 * As iniciais das duas primeiras palavras da marca que começam por maiúscula,
 * para o quadrado do menu lateral recolhido: "Devkit Produto" dá "DP", e
 * "Gestão de Frotas", "GF". Marca toda em minúscula usa as primeiras palavras.
 */
function brandInitials(name: string) {
  const { locale } = appConfig
  const words = name.split(/\s+/).filter(Boolean)
  const capitalized = words.filter(
    (word) => word.charAt(0) !== word.charAt(0).toLocaleLowerCase(locale)
  )
  return (capitalized.length > 0 ? capitalized : words)
    .slice(0, 2)
    .map((word) => word.charAt(0).toLocaleUpperCase(locale))
    .join("")
}

/**
 * `default` cabe no menu lateral, que recolhido mostra só o quadrado de 32 px;
 * `lg` é o destaque do login, acima do formulário, menor até o `sm` para o
 * nome caber na tela de 320 px.
 */
const brandSizes = {
  default: {
    root: "gap-2",
    tile: "size-8 rounded-lg text-xs",
    name: "font-semibold",
  },
  lg: {
    root: "gap-2.5 sm:gap-3",
    tile: "size-10 rounded-lg text-base sm:size-14 sm:rounded-xl sm:text-xl",
    name: "font-semibold text-xl tracking-tight sm:text-3xl",
  },
} as const

/**
 * A marca de texto do produto: as iniciais num quadrado e o nome ao lado. As
 * cores são `brand-mark` e `brand-mark-surface` e, dentro da barra lateral,
 * `sidebar-brand-mark` e `sidebar-brand-mark-surface`, para a marca continuar
 * visível quando a barra tiver outra cor de fundo. No menu recolhido, o nome
 * fica só para o leitor de tela, e o link continua com nome acessível.
 *
 * Com símbolo quadrado, o desenho entra no lugar das iniciais, com
 * `aria-hidden`. Com logotipo horizontal (símbolo e nome desenhados), o
 * desenho troca o quadrado e o nome: ele fica com `aria-hidden`, o `brandName`
 * vai num `sr-only`, a parte do nome some no menu recolhido
 * (`group-data-[collapsible=icon]:hidden`) e as cores dentro da barra lateral
 * vêm pela variante `in-data-[sidebar=sidebar]:`. O `public/favicon.svg` e o
 * do tema de login mudam junto.
 */
export function AppBrand({
  size = "default",
}: {
  size?: keyof typeof brandSizes
}) {
  const styles = brandSizes[size]

  return (
    <span className={cn("flex min-w-0 items-center", styles.root)}>
      <span
        aria-hidden="true"
        className={cn(
          "flex aspect-square shrink-0 items-center justify-center bg-brand-mark-surface font-semibold text-brand-mark in-data-[sidebar=sidebar]:bg-sidebar-brand-mark-surface in-data-[sidebar=sidebar]:text-sidebar-brand-mark",
          styles.tile
        )}
      >
        {brandInitials(appConfig.brandName)}
      </span>
      <span
        className={cn(
          "min-w-0 truncate leading-tight group-data-[collapsible=icon]:sr-only",
          styles.name
        )}
      >
        {appConfig.brandName}
      </span>
    </span>
  )
}
