import { appConfig } from "@/config/app"

export function formatNumber(value: number) {
  return new Intl.NumberFormat(appConfig.locale).format(value)
}

export function formatDate(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat(appConfig.locale, {
    dateStyle: "medium",
    timeZone: appConfig.timeZone,
  }).format(date)
}

/* Data com hora como 05/01/2027 10:00: em separado, porque juntas o Intl põe uma vírgula entre as duas. */
export function formatDateTime(value: string | Date) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  const timeZone = appConfig.timeZone
  const day = new Intl.DateTimeFormat(appConfig.locale, {
    dateStyle: "short",
    timeZone,
  })
  const time = new Intl.DateTimeFormat(appConfig.locale, {
    timeStyle: "short",
    timeZone,
  })
  return `${day.format(date)} ${time.format(date)}`
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat(appConfig.locale, {
    style: "currency",
    currency: appConfig.currency,
  }).format(value)
}

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/

/* Dia sem hora (yyyy-mm-dd) como dd/mm/aaaa, sem passar por fuso: um dia não
   muda de data conforme o relógio de quem lê. */
export function formatDay(value: string | null | undefined, fallback = "—") {
  const parts = value?.match(dayPattern)
  if (!parts) return fallback
  const [, year, month, day] = parts
  return `${day}/${month}/${year}`
}

/* O dia de um Date local como yyyy-mm-dd, o formato do campo de data. */
export function toDayValue(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")
}
