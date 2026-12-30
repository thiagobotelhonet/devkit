// O livro de aprovações (docs/aprovacoes.jsonl): uma linha por ok da pessoa, com a impressão digital do que foi aprovado.
// Quem escreve aqui é só o hook aprovado.mjs, que lê o que a pessoa digitou. Se o texto aprovado mudar, a impressão deixa
// de bater e o ok cai.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { impressaoDasTarefas, impressaoDoPlano } from './entrega.mjs';
import { CAMINHOS, git, impressao } from './projeto.mjs';

export function lerLivro(raiz) {
  const caminho = join(raiz, CAMINHOS.livro);
  if (!existsSync(caminho)) return [];
  return readFileSync(caminho, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
}

export const aprovada = (livro, tipo, alvo, atual) => Boolean(atual) && livro.some((a) => a.tipo === tipo && a.alvo === alvo && a.impressao === atual);

// O conteúdo do commit, sem o próprio livro: registrar o ok da PR não pode derrubar o ok da PR.
export function impressaoDoCommit(raiz) {
  const arvore = git(raiz, ['ls-tree', '-r', 'HEAD']);
  return arvore === null ? null : impressao(arvore.split('\n').filter((l) => !l.endsWith(`\t${CAMINHOS.livro}`)).join('\n'));
}

export function impressaoDe(raiz, tipo, alvo, base) {
  if (tipo === 'regra') return base.regras.get(alvo)?.impressao ?? null;
  const pasta = `${CAMINHOS.entregas}/${alvo}`;
  if (tipo === 'plano') return impressaoDoPlano(raiz, pasta, base);
  if (tipo === 'tarefas') return impressaoDasTarefas(raiz, pasta, base);
  return impressaoDoCommit(raiz);
}

export function gravarPedido(raiz, pedido) {
  const caminho = join(raiz, CAMINHOS.pendente);
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, `${JSON.stringify(pedido, null, 2)}\n`);
}

export function lerPedido(raiz) {
  const caminho = join(raiz, CAMINHOS.pendente);
  return existsSync(caminho) ? JSON.parse(readFileSync(caminho, 'utf8')) : null;
}

export const apagarPedido = (raiz) => rmSync(join(raiz, CAMINHOS.pendente), { force: true });

export function registrar(raiz, itens, agora = new Date()) {
  const quem = git(raiz, ['config', 'user.name']) || 'sem nome no git';
  const caminho = join(raiz, CAMINHOS.livro);
  mkdirSync(dirname(caminho), { recursive: true });
  appendFileSync(caminho, itens.map((i) => `${JSON.stringify({ quando: agora.toISOString(), quem, ...i })}\n`).join(''));
}
