// O tempo de cada etapa da entrega. Serve para duas coisas: parar a revisão que passou do limite e mostrar, depois de
// algumas entregas, qual etapa gasta tempo sem achar nada.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CAMINHOS } from './projeto.mjs';

export const ETAPAS = ['plano', 'tarefas', 'implementacao', 'conferencia', 'revisao', 'qa'];

const arquivo = (raiz, entrega) => join(raiz, entrega.pasta ? `${entrega.pasta}/tempos.json` : `${CAMINHOS.saida}/tempos-${entrega.nome}.json`);

export function lerMarcos(raiz, entrega) {
  const caminho = arquivo(raiz, entrega);
  return existsSync(caminho) ? JSON.parse(readFileSync(caminho, 'utf8')) : [];
}

export function marcar(raiz, entrega, etapa, ponta, achados, agora = new Date()) {
  const marcos = lerMarcos(raiz, entrega);
  if (ponta === 'inicio') marcos.push({ etapa, inicio: agora.toISOString() });
  else {
    const aberto = marcos.findLast((m) => m.etapa === etapa && !m.fim);
    if (!aberto) return null;
    aberto.fim = agora.toISOString();
    if (achados !== undefined) aberto.achados = achados;
  }
  mkdirSync(dirname(arquivo(raiz, entrega)), { recursive: true });
  writeFileSync(arquivo(raiz, entrega), `${JSON.stringify(marcos, null, 2)}\n`);
  return marcos;
}

export const minutos = (m, agora = new Date()) => Math.round((new Date(m.fim ?? agora) - new Date(m.inicio)) / 6000) / 10;
