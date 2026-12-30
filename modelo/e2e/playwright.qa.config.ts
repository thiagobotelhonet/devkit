import { resolve } from "node:path"
import { defineConfig } from "@playwright/test"
import base from "./playwright.config.ts"

// O roteiro da /devkit-qa: vive em e2e/qa/, fora do git, e roda no computador e no celular. O que ele achar vira teste em
// telas/, que é a suíte de verdade.
const saida = resolve(import.meta.dirname, "..", "artifacts", "qa")

// defineConfig(base, {...}) juntaria os projetos pelo nome, e o filtro @celular voltaria.
export default defineConfig({
  ...base,
  testDir: "./qa",
  outputDir: resolve(saida, "falhas"),
  reporter: [["list"]],
  projects: base.projects?.map(({ grep: _, ...projeto }) => projeto),
})
