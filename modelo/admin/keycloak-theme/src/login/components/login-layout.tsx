import "../login.css"

import { useInitialize } from "keycloakify/login/Template.useInitialize"
import {
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
  UserCogIcon,
} from "lucide-react"
import { type ReactNode, useEffect } from "react"
import { AppBrand } from "@/shared/components/app-brand"
import { AppButton } from "@/shared/components/app-button"
import { Input } from "@/shared/components/ui/input"
import type { KcContext } from "../KcContext"
import type { I18n } from "../login.i18n"
import { backToAppUrl, loginErrorMessage, toPlainText } from "../login.utils"
import { LoginAttemptedUser } from "./login-attempted-user"
import { LoginMessage } from "./login-message"

const benefits = [
  { Icon: ShieldCheckIcon, message: "showcaseSignIn" },
  { Icon: UserCogIcon, message: "showcaseAccess" },
  { Icon: MonitorSmartphoneIcon, message: "showcaseDevices" },
] as const

type LoginLayoutProps = {
  kcContext: KcContext
  i18n: I18n
  title: ReactNode
  description?: ReactNode
  /**
   * Mostra a mensagem do Keycloak acima do conteúdo. A página passa `false`
   * quando já desenha a mensagem junto do campo; quem não desenha mensagem em
   * nenhum outro lugar mantém o padrão, e a mensagem sai aqui, uma vez.
   */
  showMessage?: boolean
  /**
   * Liga o bloco do usuário tentado e o formulário de tentar outra forma. A
   * página de entrada passa `false`, porque desenha o e-mail na etapa da senha.
   */
  showAuthControls?: boolean
  children: ReactNode
}

export function LoginLayout({
  kcContext,
  i18n,
  title,
  description,
  showMessage = true,
  showAuthControls = true,
  children,
}: LoginLayoutProps) {
  const { realm, url, auth, message, isAppInitiatedAction } = kcContext
  const { msg, msgStr } = i18n
  const pageTitle = msgStr("loginTitle", realm.displayName || realm.name)

  useEffect(() => {
    document.title = pageTitle
  }, [pageTitle])

  const { isReadyToRender } = useInitialize({
    kcContext,
    doUseDefaultCss: false,
  })

  if (!isReadyToRender) {
    return null
  }

  const attemptedUsername =
    showAuthControls && auth?.showUsername && !auth.showResetCredentials
      ? auth.attemptedUsername
      : undefined
  const visibleMessage =
    showMessage &&
    message !== undefined &&
    (message.type !== "warning" || !isAppInitiatedAction)
      ? message
      : undefined
  // Só o erro passa pela lista das regras: aviso e confirmação saem como vieram.
  const messageText =
    visibleMessage === undefined
      ? undefined
      : visibleMessage.type === "error"
        ? loginErrorMessage(toPlainText(visibleMessage.summary), msgStr)
        : toPlainText(visibleMessage.summary)
  const appHref =
    messageText === undefined
      ? undefined
      : backToAppUrl(messageText, msgStr, kcContext)

  return (
    <div className="grid min-h-svh bg-shell lg:grid-cols-2">
      <aside className="hidden min-w-0 flex-col gap-12 border-border border-r bg-background px-16 py-12 text-foreground lg:flex">
        <div className="flex flex-1 flex-col justify-center gap-7">
          <div className="flex max-w-xl flex-col gap-4">
            <p className="font-semibold text-primary text-xs uppercase tracking-widest">
              {msg("showcaseEyebrow")}
            </p>
            <p className="font-semibold text-showcase tracking-tight">
              {msg("showcaseHeadline")}
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {benefits.map(({ Icon, message: benefit }) => (
              <li
                key={benefit}
                className="flex items-center gap-3 text-foreground/85"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                {msg(benefit)}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-muted-foreground text-xs">{msg("showcaseFooter")}</p>
      </aside>

      <main className="relative isolate flex flex-col gap-4 overflow-hidden bg-shell p-6 md:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 -right-40 -z-10 size-120 rounded-full bg-brand/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 -left-32 -z-10 size-96 rounded-full bg-primary/10 blur-3xl"
        />

        <div className="flex flex-1 items-center justify-center">
          <div className="flex w-full max-w-sm flex-col gap-6">
            <div className="mb-4">
              <AppBrand size="lg" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className="font-semibold text-3xl tracking-tight">{title}</h1>
              {description && (
                <p className="text-balance text-muted-foreground text-sm">
                  {description}
                </p>
              )}
            </div>

            {attemptedUsername !== undefined && (
              <LoginAttemptedUser
                email={attemptedUsername}
                switchLabel={msg("loginRestart")}
                switchHref={url.loginRestartFlowUrl}
              />
            )}

            {visibleMessage !== undefined && messageText !== undefined && (
              <LoginMessage type={visibleMessage.type} text={messageText} />
            )}

            {appHref !== undefined && (
              <AppButton
                variant="outline"
                size="lg"
                nativeButton={false}
                render={<a href={appHref} />}
              >
                {msg("backToApplication")}
              </AppButton>
            )}

            {children}

            {showAuthControls && auth?.showTryAnotherWayLink && (
              <form action={url.loginAction} method="post" noValidate>
                <Input type="hidden" name="tryAnotherWay" value="on" />
                <AppButton type="submit" variant="link" className="px-0">
                  {msg("doTryAnotherWay")}
                </AppButton>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
