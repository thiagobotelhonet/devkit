import type { ReactNode } from "react"
import { Alert, AlertDescription } from "@/shared/components/ui/alert"
import { messageStyles } from "./login-message"

type LoginNoticeProps = {
  /** Escolhe o ícone e a cor do selo da mensagem. */
  tone: "info" | "error"
  /**
   * Texto do Keycloak, já resolvido pela página. Opcional porque a página de
   * informação sem cabeçalho próprio leva a mensagem para o título: repeti-la
   * aqui imprimiria a mesma frase duas vezes.
   */
  message?: ReactNode
  /** Detalhe da página, como a lista de ações pendentes. */
  children?: ReactNode
  /**
   * As saídas da página, montadas por ela. Obrigatória no tipo, para nenhuma
   * página esquecer de decidir o que oferece. Pode vir vazia quando o Keycloak
   * pede a página sem caminho de volta (`skipLink`).
   */
  actions: ReactNode
}

/** O corpo das páginas sem formulário: a mensagem, o detalhe e as saídas. */
export function LoginNotice({
  tone,
  message,
  children,
  actions,
}: LoginNoticeProps) {
  const { Icon, className } = messageStyles[tone]

  return (
    <div className="flex flex-col gap-6">
      {/* Sem mensagem, o selo sai junto: uma moldura vazia só faria ruído. */}
      {message !== undefined && (
        <Alert className={className}>
          <Icon />
          <AlertDescription className="text-foreground">
            {message}
          </AlertDescription>
        </Alert>
      )}

      {children}

      <div className="flex flex-col gap-2">{actions}</div>
    </div>
  )
}
