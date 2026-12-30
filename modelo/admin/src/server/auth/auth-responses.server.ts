export const loginRequiredHeader = "x-login-required"

export function redirectTo(location: string, cookies: string[], status = 302) {
  const headers = new Headers({ location, "cache-control": "no-store" })
  for (const cookie of cookies) headers.append("set-cookie", cookie)
  return new Response(null, { status, headers })
}

/**
 * Um ProblemDetails no formato da API. O `code` é o que a API mandaria para o
 * mesmo resultado, pelo qual o app decide; o `detail` aparece como está.
 */
export function problem(
  status: number,
  title: string,
  headers?: HeadersInit,
  { code, detail }: { code?: string; detail?: string } = {}
) {
  const response = Response.json(
    {
      type: "about:blank",
      title,
      status,
      ...(code && { code }),
      ...(detail && { detail }),
    },
    { status, headers }
  )
  response.headers.set("content-type", "application/problem+json")
  response.headers.set("cache-control", "no-store")
  return response
}

/** O app lê esta resposta como "vá para o login", ao contrário de um 401 da API. */
export function loginRequired(cookies: string[] = []) {
  const response = problem(401, "Sua sessão terminou. Entre de novo.", {
    [loginRequiredHeader]: "true",
  })
  for (const cookie of cookies) response.headers.append("set-cookie", cookie)
  return response
}

/** Página simples para as falhas raras do próprio login. O `message` entra no HTML como está: só constantes. */
export function loginErrorPage(
  status: number,
  message: string,
  cookies: string[] = []
) {
  const response = plainPage(
    status,
    "Não foi possível entrar",
    message,
    '<p><a href="/auth/login">Tentar de novo</a></p>'
  )
  for (const cookie of cookies) response.headers.append("set-cookie", cookie)
  return response
}

/** A saída falhou no Keycloak e a sessão continua; o app lê o código e mostra a página `/saida` dele. */
const signOutFailedCode = "Auth.SignOutFailed"

export function signOutFailed(status: number) {
  return problem(status, "Não foi possível sair", undefined, {
    code: signOutFailedCode,
  })
}

/**
 * Tentar de novo repete a saída como envio de formulário desta origem, com o
 * cookie da sessão mantido para ainda conseguir encerrar a sessão do provedor.
 * Um link para o login deixaria o provedor, com a sessão dele ainda aberta,
 * entrar com a pessoa de novo sem pedir a senha.
 */
export function logoutErrorPage(status: number, message: string) {
  return plainPage(
    status,
    "Não foi possível sair",
    message,
    '<form method="post" action="/auth/logout"><button type="submit">Tentar de novo</button></form>'
  )
}

function plainPage(
  status: number,
  heading: string,
  message: string,
  retry: string
) {
  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Devkit Produto</title></head>
<body>
<h1>${heading}</h1>
<p>${message}</p>
${retry}
</body>
</html>`

  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  })
}
