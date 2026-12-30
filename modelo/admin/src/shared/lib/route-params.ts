import { z } from "zod"

const guidSchema = z.guid()

/* O id do endereço como a API responde, em minúsculas. O que não é um GUID vira "": a tela diz que o registro não existe
   sem chamar a API. */
export function guidParam(value: string) {
  return guidSchema.safeParse(value).success ? value.toLowerCase() : ""
}
