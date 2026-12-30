import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { keycloakify } from "keycloakify/vite-plugin"
import { defineConfig } from "vite"
import { localPorts } from "../local-ports.ts"

// O atalho @/ vem do tsconfig.json do front (admin/), que aponta para admin/src: o tema usa os componentes e as cores do
// front. As páginas simuladas (pnpm dev:login) sobem na porta LOGIN_THEME_PORT do ambiente local
// (../local-ports.ts); o build não lê porta.
export default defineConfig(async ({ command }) => ({
  resolve: { tsconfigPaths: true },
  plugins: [
    viteReact(),
    tailwindcss(),
    keycloakify({
      themeName: "devkit-produto",
      accountThemeImplementation: "none",
      environmentVariables: [
        { name: "DEVKIT_PRODUTO_WEB_ORIGIN", default: "" },
      ],
    }),
  ],
  server:
    command === "serve"
      ? { port: (await localPorts()).LOGIN_THEME_PORT }
      : undefined,
}))
