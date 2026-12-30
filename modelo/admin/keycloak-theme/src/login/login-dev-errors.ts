/**
 * Monta o `messagesPerField` dos cenários do `dev:login` a partir de um mapa de
 * campo para mensagem. Mora fora do `login-dev-context.ts` porque os cenários de
 * cada página também o usam, e importar de lá criaria ciclo.
 */
export function fieldErrors(errors: Record<string, string>) {
  return {
    get: (fieldName: string) => errors[fieldName] ?? "",
    existsError: (...fieldNames: string[]) =>
      fieldNames.some((fieldName) => fieldName in errors),
  }
}
