import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

/* Sem o plugin do TanStack Start: ele regeneraria a árvore de rotas a cada execução. */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [react()],
  test: {
    globals: true,
    env: { VITE_API_URL: "http://localhost/api/v1/" },
    unstubGlobals: true,
    unstubEnvs: true,
    maxWorkers: 4,
    // Os fluxos que montam o app inteiro levam por volta de 1 s aqui e passam
    // dos 5 s padrão no runner do CI, que tem 2 vCPU (TST-11).
    testTimeout: 15_000,
    projects: [
      {
        extends: true,
        test: {
          name: "web",
          environment: "jsdom",
          setupFiles: ["./vitest.setup.ts"],
          include: [
            "src/**/*.{test,spec}.{ts,tsx}",
            "keycloak-theme/src/**/*.{test,spec}.{ts,tsx}",
          ],
          exclude: ["src/server/**"],
        },
      },
      {
        extends: true,
        test: {
          // O BFF roda no Node: o Request dele aceita os cabeçalhos Origin e
          // Cookie que um ambiente de navegador bloqueia.
          name: "server",
          environment: "node",
          include: ["src/server/**/*.{test,spec}.ts"],
        },
      },
    ],
  },
})
