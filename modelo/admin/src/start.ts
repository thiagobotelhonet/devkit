import { createStart } from "@tanstack/react-start"

/* SPA: o servidor responde com a casca, e rotas, guardas e dados rodam no
   navegador, onde estão o cookie da sessão e o BFF (DB-WEB-02). */
export const startInstance = createStart(() => ({ defaultSsr: false }))
