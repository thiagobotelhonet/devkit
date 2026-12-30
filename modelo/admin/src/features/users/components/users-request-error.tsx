import { readApiProblem, resourceDeniedCode } from "@/shared/api/api-problem"
import { RequestError } from "@/shared/components/request-error"

/*
 * Nas gravações de usuários, a API confere de novo, sob a trava do comando, se quem age é administrador ativo. O 403
 * Authorization.ResourceDenied é a conta de quem age desativada por outro administrador enquanto a ação esperava, e a
 * recusa vem antes de qualquer gravação.
 */
export const resourceDeniedMessage =
  "Nada foi gravado: a API não reconhece mais a sua conta como administrador ativo. Peça a outro administrador para conferir o seu acesso."

/* Só as gravações de usuários usam este alerta: a falha do servidor mostra a mensagem de ação. */
export function UsersRequestError({ error }: { error: unknown }) {
  const denied = readApiProblem(error)?.code === resourceDeniedCode
  return (
    <RequestError
      error={error}
      kind="action"
      message={denied ? resourceDeniedMessage : undefined}
    />
  )
}
