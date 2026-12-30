export const appConfig = {
  name: "Devkit Produto",
  /**
   * A marca no AppBrand. Começa igual ao `name`; o nome do produto nos textos
   * continua o `name` quando a marca for outra.
   */
  brandName: "Devkit Produto",
  locale: "pt-BR",
  currency: "BRL",
  timeZone: "America/Sao_Paulo",
  storageKey: "devkit-produto-web",
} as const

export const isDemo = import.meta.env.DEV && import.meta.env.MODE === "mock"
