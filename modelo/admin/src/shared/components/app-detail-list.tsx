type AppDetailItem = { label: string; value: React.ReactNode }

const isEmpty = (value: React.ReactNode) =>
  value === null || value === undefined || value === ""

/* Os campos de um registro, para ler: o nome em cima e o valor embaixo. Campo vazio mostra um traço, para ninguém achar
   que faltou carregar. */
export function AppDetailList({ items }: { items: AppDetailItem[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 @xl/main:grid-cols-2">
      {items.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="wrap-anywhere">{isEmpty(value) ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  )
}
