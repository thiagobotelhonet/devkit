import { appConfig } from "@/config/app"

/* "1.234,56": o ponto só separa milhar quando fecha grupos de três. */
const grouped = /^\d{1,3}(?:\.\d{3})+(?:,\d*)?$/
const withComma = /^(?:\d+,?\d*|,\d+)$/
/* "1234.56", como sai de planilha e calculadora. */
const withPoint = /^\d+\.\d+$/

/* O número que a pessoa digitou: `null` é campo vazio, e `undefined`, texto que não é número. Com `maxDigits`, casa
   decimal a mais também não é: melhor recusar do que arredondar calado. */
export function parseDecimal(
  text: string,
  maxDigits = Number.POSITIVE_INFINITY
): number | null | undefined {
  const typed = text.replace(/\s/g, "").replace(/^(-?)R\$/i, "$1")
  if (typed === "") return null
  const unsigned = typed.replace(/^-/, "")
  let plain: string
  if (grouped.test(unsigned) || withComma.test(unsigned))
    plain = unsigned.replaceAll(".", "").replace(",", ".")
  else if (withPoint.test(unsigned)) plain = unsigned
  else return undefined
  if ((plain.split(".")[1] ?? "").length > maxDigits) return undefined
  return Number(plain) * (typed.startsWith("-") ? -1 : 1)
}

/* O número como a pessoa o digitaria: 1.234,50. */
export function formatDecimal(value: number, digits = 2) {
  return new Intl.NumberFormat(appConfig.locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}
