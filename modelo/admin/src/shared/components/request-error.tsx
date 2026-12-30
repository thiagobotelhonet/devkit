import { CircleAlertIcon } from "lucide-react"
import {
  errorMessage,
  type FailureKind,
  isLoginRequiredError,
} from "@/shared/api/client"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert"
import { Button } from "@/shared/components/ui/button"

/*
 * `message` substitui o texto padrão quando o módulo sabe explicar melhor o `code` da API. `kind` escolhe a mensagem
 * da falha do servidor: leitura (lista, tela) ou ação (salvar). A sessão terminada não mostra nada: a página já está
 * indo para o login (RN-AUT-22).
 */
export function RequestError({
  error,
  kind,
  message,
  onRetry,
  retryLabel = "Tentar novamente",
}: {
  error: unknown
  kind: FailureKind
  message?: string
  onRetry?: () => void
  retryLabel?: string
}) {
  if (isLoginRequiredError(error)) return null
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>Algo deu errado</AlertTitle>
      <AlertDescription>
        <p>{message ?? errorMessage(error, kind)}</p>
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}
