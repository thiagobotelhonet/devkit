import { ArrowLeftIcon } from "lucide-react"
import { AppButton } from "@/shared/components/app-button"
import { LoginLayout } from "../components/login-layout"
import { LoginNotice } from "../components/login-notice"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import {
  backToAppUrl,
  firstFilledUrl,
  freshLoginUrl,
  loginErrorMessage,
  toPlainText,
} from "../login.utils"

type InfoPageProps = {
  kcContext: Extract<KcContext, { pageId: "info.ftl" }>
  i18n: I18n
}

type ExitLink = {
  href: string
  labelKey: "backToApplication" | "proceedWithAction" | "backToLogin"
}

/**
 * Precedência da saída: com tempo esgotado ou muitas tentativas, "Voltar para
 * o Devkit Produto" (RN-AUT-31); depois o endereço que o Keycloak manda na página
 * (`pageRedirectUri`, depois `actionUri`); na falta dele, um login novo pelo
 * início do Devkit Produto (`freshLoginUrl`). `skipLink` é o único caso em que a
 * página fica sem saída.
 */
function resolveExitLink(params: {
  skipLink: boolean
  appHref: string | undefined
  pageRedirectUri: string | undefined
  actionUri: string | undefined
  loginHref: string | undefined
}): ExitLink | undefined {
  const { skipLink, appHref, pageRedirectUri, actionUri, loginHref } = params

  if (skipLink) {
    return undefined
  }

  if (appHref !== undefined) {
    return { href: appHref, labelKey: "backToApplication" }
  }

  const redirectHref = firstFilledUrl(pageRedirectUri)

  if (redirectHref !== undefined) {
    return { href: redirectHref, labelKey: "backToApplication" }
  }

  const actionHref = firstFilledUrl(actionUri)

  if (actionHref !== undefined) {
    return { href: actionHref, labelKey: "proceedWithAction" }
  }

  if (loginHref !== undefined) {
    return { href: loginHref, labelKey: "backToLogin" }
  }

  return undefined
}

/**
 * Página de informação do Keycloak, como a da senha nova salva (RN-AUT-16) e a
 * do link de senha nova já usado (RN-AUT-14).
 */
export function InfoPage({ kcContext, i18n }: InfoPageProps) {
  const {
    message,
    messageHeader,
    requiredActions,
    skipLink,
    pageRedirectUri,
    actionUri,
  } = kcContext
  const { msg, msgStr, advancedMsgStr } = i18n

  // Só o erro passa pela lista das regras, como no layout.
  const plainSummary = toPlainText(message.summary).trim()
  const summary =
    message.type === "error"
      ? loginErrorMessage(plainSummary, msgStr)
      : plainSummary
  const header =
    messageHeader === undefined
      ? undefined
      : toPlainText(advancedMsgStr(messageHeader)).trim()
  const title = header ?? summary
  // A página não mostra a mesma frase duas vezes: a comparação é no texto já
  // resolvido, porque o cabeçalho é chave de mensagem e pode resolver para a
  // mesma frase da mensagem.
  const noticeMessage = summary === title ? undefined : summary
  const pendingActions = requiredActions ?? []
  const exitLink = resolveExitLink({
    skipLink,
    appHref: backToAppUrl(summary, msgStr, kcContext),
    pageRedirectUri,
    actionUri,
    loginHref: freshLoginUrl(kcContext),
  })

  return (
    <LoginLayout
      kcContext={kcContext}
      i18n={i18n}
      title={title}
      showMessage={false}
      showAuthControls={false}
    >
      <LoginNotice
        tone={message.type === "error" ? "error" : "info"}
        message={noticeMessage}
        actions={
          exitLink && (
            <AppButton
              variant="outline"
              size="lg"
              nativeButton={false}
              render={<a href={exitLink.href} />}
            >
              {exitLink.labelKey === "backToLogin" && <ArrowLeftIcon />}
              {msg(exitLink.labelKey)}
            </AppButton>
          )
        }
      >
        {pendingActions.length > 0 && (
          <ul className="list-disc pl-5 text-sm">
            {pendingActions.map((requiredAction) => (
              <li key={requiredAction}>
                {advancedMsgStr(`requiredAction.${requiredAction}`)}
              </li>
            ))}
          </ul>
        )}
      </LoginNotice>
    </LoginLayout>
  )
}
