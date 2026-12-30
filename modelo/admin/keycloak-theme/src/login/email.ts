/**
 * Conferência do e-mail no navegador. As duas páginas tiram
 * os espaços das pontas e mandam o e-mail sem eles. Maiúsculas e minúsculas
 * seguem como digitadas: o Keycloak não diferencia.
 */
export type EmailCheck = { ok: true; email: string } | { ok: false }

/**
 * Página de entrada (RN-AUT-05): exatamente um "@", com texto antes e depois.
 * O e-mail não vai ao Keycloak antes da senha (RN-AUT-04), então esta é a
 * única conferência que a etapa do e-mail tem.
 */
export function checkLoginEmail(typed: string): EmailCheck {
  const email = typed.trim()
  const [local, domain, ...rest] = email.split("@")
  if (rest.length > 0 || !local || !domain) return { ok: false }
  return { ok: true, email }
}

/**
 * "Esqueceu a senha?" (RN-AUT-12): recusa só o vazio. O Keycloak confere o
 * campo vazio antes de tirar os espaços, por isso a conferência é aqui; o
 * formato não é conferido, e qualquer pedido recebe a mesma confirmação
 * (RN-AUT-13).
 */
export function checkResetEmail(typed: string): EmailCheck {
  const email = typed.trim()
  return email ? { ok: true, email } : { ok: false }
}
