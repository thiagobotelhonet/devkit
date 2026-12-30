// O projeto onde o devkit está instalado: pastas, config, git e o jeito de os scripts responderem.
// Contrato dos scripts: uma linha de JSON no stdout quando dá certo (saída 0); quando falta algo, a mensagem para a
// pessoa no stderr (saída 1); comando errado, saída 2.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const CAMINHOS = {
  regras: 'docs/regras',
  entregas: 'docs/entregas',
  livro: 'docs/aprovacoes.jsonl',
  licoes: 'docs/licoes.md',
  constitution: 'docs/constitution.md',
  identidade: 'docs/design/identidade.md',
  config: '.devkit/config.json',
  saida: '.devkit/saida',
  pendente: '.devkit/saida/pendente.json',
  mapa: '.devkit/saida/mapa.html',
};

export const PADRAO = {
  produto: '',
  repositorio: '',
  branchBase: 'main',
  codigo: ['back/', 'admin/', 'e2e/'],
  testes: { api: ['back/tests/'], tela: ['admin/', 'e2e/'] },
  pequena: { arquivos: 8, linhas: 120 },
  limiteDaRevisaoEmMinutos: 30,
};

export class Falta extends Error {}

export function git(raiz, args) {
  try {
    return execFileSync('git', args, { cwd: raiz, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\n$/, '');
  } catch {
    return null;
  }
}

export function acharRaiz(de = process.cwd()) {
  let pasta = resolve(de);
  while (!existsSync(pasta)) pasta = dirname(pasta);
  for (;;) {
    if (existsSync(join(pasta, CAMINHOS.config))) return pasta;
    const acima = dirname(pasta);
    if (acima === pasta) return null;
    pasta = acima;
  }
}

export function lerConfig(raiz) {
  const lida = JSON.parse(readFileSync(join(raiz, CAMINHOS.config), 'utf8'));
  return { ...PADRAO, ...lida, testes: { ...PADRAO.testes, ...lida.testes }, pequena: { ...PADRAO.pequena, ...lida.pequena } };
}

export const lerTexto = (raiz, caminho) => {
  const completo = join(raiz, caminho);
  return existsSync(completo) ? readFileSync(completo, 'utf8').replace(/\r\n/g, '\n') : null;
};

export const impressao = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 16);

// Comentário HTML não conta: é instrução do modelo para quem preenche. As linhas ficam no lugar.
export const semComentarios = (texto) => texto.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ''));

export function campo(texto, nome) {
  const m = texto.match(new RegExp(`^\\*\\*${nome}:\\*\\*[ \\t]*(.*?)[ \\t]*$`, 'm'));
  return m ? m[1] : null;
}

// As linhas de uma seção "## Título", sem o título.
export function secao(texto, titulo) {
  const linhas = texto.split('\n');
  const inicio = linhas.findIndex((l) => l.trim().toLowerCase() === `## ${titulo.toLowerCase()}`);
  if (inicio === -1) return null;
  const tamanho = linhas.slice(inicio + 1).findIndex((l) => /^## /.test(l));
  return linhas.slice(inicio + 1, tamanho === -1 ? undefined : inicio + 1 + tamanho).join('\n');
}

export function tabela(texto) {
  const linhas = (texto ?? '').split('\n').filter((l) => /^\s*\|/.test(l));
  const celulas = linhas.map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
  if (celulas.length < 2) return { cabecalho: celulas[0] ?? [], linhas: [] };
  return { cabecalho: celulas[0], linhas: celulas.slice(1).filter((c) => !c.every((x) => /^:?-+:?$/.test(x))) };
}

// Roda um script: comandos é { nome: (raiz, args) => resposta }. A resposta vira JSON; Falta vira mensagem.
export async function rodar(comandos, uso) {
  const [nome, ...args] = process.argv.slice(2);
  if (!Object.hasOwn(comandos, nome ?? '')) {
    process.stderr.write(`${uso}\n`);
    process.exitCode = 2;
    return;
  }
  const raiz = acharRaiz();
  if (!raiz) {
    process.stderr.write(`Não achei o ${CAMINHOS.config}: rode dentro de um projeto com o devkit instalado.\n`);
    process.exitCode = 1;
    return;
  }
  try {
    const resposta = await comandos[nome](raiz, args);
    if (resposta?.reprovado) process.exitCode = 1;
    process.stdout.write(`${JSON.stringify(resposta)}\n`);
  } catch (erro) {
    if (!(erro instanceof Falta)) throw erro;
    process.stderr.write(`${erro.message}\n`);
    process.exitCode = 1;
  }
}
