// O que todo hook do devkit faz igual: ler a entrada do Claude Code e responder. Entrada que não se lê não trava a sessão.
import { isAbsolute, join } from 'node:path';
import { acharRaiz } from '../scripts/lib/projeto.mjs';

export async function lerEntrada() {
  let texto = '';
  for await (const pedaco of process.stdin) texto += pedaco;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export const raizDe = (entrada, arquivo) => acharRaiz(arquivo ? (isAbsolute(arquivo) ? arquivo : join(entrada.cwd ?? process.cwd(), arquivo)) : entrada.cwd) ?? acharRaiz(process.env.CLAUDE_PROJECT_DIR);

// Saída 2 no PreToolUse barra a ferramenta e devolve o motivo ao Claude.
export function barrar(motivo) {
  process.stderr.write(`devkit: ${motivo}\n`);
  process.exitCode = 2;
}

export const contar = (evento, texto) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: evento, additionalContext: texto } }));
