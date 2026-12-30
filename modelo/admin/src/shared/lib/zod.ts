import { z } from "zod"

/* Uma mensagem que o esquema não escreve chega à tela em português do mesmo jeito (FRM-04). */
export function configureZod() {
  z.config(z.locales.ptBR())
}
