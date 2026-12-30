import type { DeepPartial } from "keycloakify/tools/DeepPartial"
import type { KcContext } from "../KcContext"
import { fieldErrors } from "../login-dev-errors"

const oneCredential = [{ id: "id1", userLabel: "Celular do trabalho" }]

const twoCredentials = [
  { id: "id1", userLabel: "Celular do trabalho" },
  { id: "id2", userLabel: "Celular pessoal" },
]

export const loginOtpScenarios = {
  padrao: {
    otpLogin: { userOtpCredentials: oneCredential },
  },
  "dois-dispositivos": {
    otpLogin: {
      userOtpCredentials: twoCredentials,
      selectedCredentialId: "id2",
    },
  },
  "codigo-invalido": {
    otpLogin: { userOtpCredentials: oneCredential },
    // O erro do código vem em "totp", mesmo com o campo chamado "otp".
    messagesPerField: fieldErrors({
      totp: "Código inválido. Use o próximo código que o aplicativo mostrar.",
    }),
  },
  // O bloqueio por tentativas também chega no campo do código (RN-AUT-08).
  bloqueio: {
    otpLogin: { userOtpCredentials: oneCredential },
    messagesPerField: fieldErrors({
      totp: "Muitas tentativas de entrar em pouco tempo. Aguarde alguns minutos e tente de novo.",
    }),
  },
} satisfies Record<
  string,
  DeepPartial<Extract<KcContext, { pageId: "login-otp.ftl" }>>
>
