import { UserRoundIcon } from "lucide-react"
import type { ReactNode } from "react"
import { AppButton } from "@/shared/components/app-button"

type LoginAttemptedUserProps = {
  email: string
  /** Rótulo da troca, "Trocar de usuário". */
  switchLabel: ReactNode
} & (
  | {
      /** Endereço do Keycloak que reinicia o login (`url.loginRestartFlowUrl`). */
      switchHref: string
      onSwitch?: never
    }
  | {
      /** Volta à etapa do e-mail sem sair da página (RN-AUT-06). */
      onSwitch: () => void
      switchHref?: never
    }
)

/**
 * O e-mail de quem está entrando, sem edição, e a troca de usuário: a página de
 * senha (RN-AUT-06) e as páginas seguintes do login mostram o mesmo bloco.
 */
export function LoginAttemptedUser({
  email,
  switchLabel,
  switchHref,
  onSwitch,
}: LoginAttemptedUserProps) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-2">
      <UserRoundIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate font-medium text-sm">{email}</span>
      {switchHref === undefined ? (
        <AppButton
          type="button"
          variant="link"
          size="sm"
          onClick={onSwitch}
          className="ml-auto h-auto px-0"
        >
          {switchLabel}
        </AppButton>
      ) : (
        <AppButton
          variant="link"
          size="sm"
          nativeButton={false}
          render={<a href={switchHref} />}
          className="ml-auto h-auto px-0"
        >
          {switchLabel}
        </AppButton>
      )}
    </div>
  )
}
