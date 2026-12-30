import { AppButton } from "@/shared/components/app-button"
import { LoginLayout } from "../components/login-layout"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { firstFilledUrl, loginExitUrl } from "../login.utils"

type LoginPageExpiredPageProps = {
  kcContext: Extract<KcContext, { pageId: "login-page-expired.ftl" }>
  i18n: I18n
}

/**
 * Página expirada do Keycloak. A mensagem dele, como a de tempo esgotado com
 * "Voltar para o Devkit Produto", sai pelo layout (RN-AUT-31).
 */
export function LoginPageExpiredPage({
  kcContext,
  i18n,
}: LoginPageExpiredPageProps) {
  const { url } = kcContext
  const { msg } = i18n

  // Reiniciar cai no início do Devkit Produto quando o Keycloak não manda endereço,
  // porque o Devkit Produto sem sessão leva ao login. Continuar não tem reserva: nenhum
  // outro endereço retoma o login de onde parou.
  const restartHref = firstFilledUrl(
    url.loginRestartFlowUrl,
    loginExitUrl(kcContext)
  )
  const continueHref = firstFilledUrl(url.loginAction)

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={msg("pageExpiredTitle")}
    >
      <div className="flex flex-col gap-2">
        {continueHref !== undefined && (
          <AppButton
            variant="brand"
            size="lg"
            nativeButton={false}
            render={<a href={continueHref} />}
          >
            {msg("pageExpiredMsg2")}
          </AppButton>
        )}
        {restartHref !== undefined && (
          <AppButton
            variant="outline"
            size="lg"
            nativeButton={false}
            render={<a href={restartHref} />}
          >
            {msg("pageExpiredMsg1")}
          </AppButton>
        )}
      </div>
    </LoginLayout>
  )
}
