import { cn } from "@/shared/lib/utils"

/* Quanto da largura o painel lateral ocupa; as seções ficam com o resto. A
   medida vem do contêiner `main`, não da janela (COR-09). */
const asideColumns = {
  third: { grid: "@5xl/main:grid-cols-3", sections: "@5xl/main:col-span-2" },
  quarter: { grid: "@5xl/main:grid-cols-4", sections: "@5xl/main:col-span-3" },
}

/* Formulário de página inteira (FRM-13): as seções numa coluna com largura
   máxima e, quando há, o contexto da tarefa num painel lateral fixo à direita
   (FRM-15). Em tela estreita o painel desce para baixo das seções. */
export function AppFormLayout({
  aside,
  asideWidth = "third",
  className,
  children,
}: {
  aside?: React.ReactNode
  asideWidth?: keyof typeof asideColumns
  className?: string
  children: React.ReactNode
}) {
  if (!aside) {
    return (
      <div
        data-slot="form-layout"
        className={cn("flex max-w-4xl flex-col gap-6", className)}
      >
        {children}
      </div>
    )
  }
  const columns = asideColumns[asideWidth]
  return (
    <div
      data-slot="form-layout"
      className={cn("grid items-start gap-6", columns.grid, className)}
    >
      <div className={cn("flex flex-col gap-6", columns.sections)}>
        {children}
      </div>
      <aside className="@5xl/main:sticky @5xl/main:top-4">{aside}</aside>
    </div>
  )
}
