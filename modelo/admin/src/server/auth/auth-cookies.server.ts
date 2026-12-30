type CookieOptions = {
  sameSite: "Lax" | "Strict"
  secure: boolean
  maxAgeSeconds?: number
}

/**
 * O prefixo `__Host-` exige HTTPS. Em HTTP simples, no desenvolvimento, os
 * cookies mantêm os mesmos atributos sem o prefixo.
 */
export function authCookies(appOrigin: string) {
  const secure = appOrigin.startsWith("https:")
  const prefix = secure ? "__Host-" : ""

  return {
    secure,
    session: `${prefix}devkit-produto-session`,
    /**
     * Um cookie por tentativa de login, com o nome do `state` dela: duas abas
     * mandadas ao login ao mesmo tempo guardariam só a tentativa da última.
     */
    loginAttempt: (state: string) => `${prefix}devkit-produto-login-${state}`,
  }
}

export function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie")
  if (!header) return undefined

  for (const part of header.split(/;\s*/)) {
    const separator = part.indexOf("=")
    if (separator > 0 && part.slice(0, separator) === name) {
      return part.slice(separator + 1)
    }
  }

  return undefined
}

export function serializeCookie(
  name: string,
  value: string,
  { sameSite, secure, maxAgeSeconds }: CookieOptions
) {
  return [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite}`,
    maxAgeSeconds === undefined ? undefined : `Max-Age=${maxAgeSeconds}`,
    secure ? "Secure" : undefined,
  ]
    .filter(Boolean)
    .join("; ")
}

export function expiredCookie(name: string, options: CookieOptions) {
  return serializeCookie(name, "", { ...options, maxAgeSeconds: 0 })
}
