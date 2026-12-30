// O openapi-typescript monta os tipos pela API JS do compilador, que o
// TypeScript 7 do projeto não tem. Só para ele, `typescript` vira o
// `typescript-5` do package.json. Remova junto com o `typescript-5` quando o
// openapi-typescript aceitar o TypeScript 7.
export async function resolve(specifier, context, nextResolve) {
  if (
    specifier === "typescript" &&
    context.parentURL?.includes("openapi-typescript")
  ) {
    return nextResolve("typescript-5", context)
  }
  return nextResolve(specifier, context)
}
