// Põe o devkit num projeto, ou atualiza. O que é do kit é regravado; o que é do projeto (config, docs, o resto do
// CLAUDE.md e do settings.json) fica como está.
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { PADRAO, git } from '../core/scripts/lib/projeto.mjs';

const CORE = join(import.meta.dirname, '..', 'core');
const INICIO = '<!-- devkit:inicio (gerado: a próxima atualização regrava este bloco) -->';
const FIM = '<!-- devkit:fim -->';
const NO_GITIGNORE = ['.devkit/saida/'];

const ler = (caminho) => (existsSync(caminho) ? readFileSync(caminho, 'utf8') : null);
function gravar(caminho, texto) {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, texto);
}

export function mesclarHooks(atual, doKit) {
  const novo = structuredClone(atual ?? {});
  novo.hooks ??= {};
  const ehDoKit = (h) => JSON.stringify([h.command, h.args]).includes('/.devkit/hooks/');
  for (const [evento, grupos] of Object.entries(novo.hooks)) {
    novo.hooks[evento] = grupos.map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((h) => !ehDoKit(h)) })).filter((g) => g.hooks.length);
    if (!novo.hooks[evento].length) delete novo.hooks[evento];
  }
  for (const { evento, matcher, script, timeout } of doKit)
    (novo.hooks[evento] ??= []).push({ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: 'node', args: [`\${CLAUDE_PROJECT_DIR}/.devkit/hooks/${script}`], timeout }] });
  return novo;
}

export function comBloco(texto, bloco) {
  const novo = `${INICIO}\n${bloco.trim()}\n${FIM}`;
  if (texto === null) return `# CLAUDE.md\n\n${novo}\n`;
  const i = texto.indexOf('<!-- devkit:inicio');
  const f = texto.indexOf(FIM);
  if (i === -1 && f === -1) return `${texto.trimEnd()}\n\n${novo}\n`;
  if (i === -1 || f < i) throw new Error('O bloco do devkit no CLAUDE.md está sem o começo ou sem o fim: acerte as marcas antes de atualizar.');
  return texto.slice(0, i) + novo + texto.slice(f + FIM.length);
}

export function instalar(destino, { produto } = {}) {
  if (git(destino, ['rev-parse', '--show-toplevel']) === null) throw new Error(`${destino} não é um repositório do git: rode git init antes.`);
  const { version } = JSON.parse(readFileSync(join(CORE, '..', 'package.json'), 'utf8'));
  const avisos = [];

  // Lidos antes de gravar qualquer coisa: arquivo quebrado para aqui, sem deixar meia instalação.
  const caminhoSettings = join(destino, '.claude/settings.json');
  const settings = mesclarHooks(JSON.parse(ler(caminhoSettings) ?? '{}'), JSON.parse(readFileSync(join(CORE, 'hooks.json'), 'utf8')));
  const claude = comBloco(ler(join(destino, 'CLAUDE.md')), readFileSync(join(CORE, 'projeto/CLAUDE.md'), 'utf8'));
  const caminhoConfig = join(destino, '.devkit/config.json');
  const jaTinha = ler(caminhoConfig);
  const config = { ...PADRAO, produto: produto ?? basename(destino), ...JSON.parse(jaTinha ?? '{}'), versao: version };

  for (const pasta of ['hooks', 'git-hooks', 'scripts']) {
    rmSync(join(destino, '.devkit', pasta), { recursive: true, force: true });
    cpSync(join(CORE, pasta), join(destino, '.devkit', pasta), { recursive: true });
  }
  chmodSync(join(destino, '.devkit/git-hooks/pre-commit'), 0o755);
  // Skill e revisor do kit que deixaram de existir saem; os do projeto têm outro nome e ficam.
  for (const pasta of ['skills', 'agents']) {
    const la = join(destino, '.claude', pasta);
    if (existsSync(la)) for (const nome of readdirSync(la)) if (nome.startsWith('devkit-')) rmSync(join(la, nome), { recursive: true });
    cpSync(join(CORE, pasta), la, { recursive: true });
  }
  gravar(caminhoSettings, `${JSON.stringify(settings, null, 2)}\n`);
  gravar(caminhoConfig, `${JSON.stringify(config, null, 2)}\n`);
  gravar(join(destino, 'CLAUDE.md'), claude);
  // Documento do projeto nasce pronto e, depois disso, é do projeto.
  cpSync(join(CORE, 'projeto/docs'), join(destino, 'docs'), { recursive: true, force: false });

  const ignorados = ler(join(destino, '.gitignore')) ?? '';
  const faltam = NO_GITIGNORE.filter((l) => !ignorados.split('\n').includes(l));
  if (faltam.length) gravar(join(destino, '.gitignore'), `${ignorados}${ignorados && !ignorados.endsWith('\n') ? '\n' : ''}${faltam.join('\n')}\n`);

  const hooksPath = git(destino, ['config', '--get', 'core.hooksPath']);
  if (hooksPath === null) git(destino, ['config', '--local', 'core.hooksPath', '.devkit/git-hooks']);
  else if (hooksPath !== '.devkit/git-hooks') avisos.push(`O git deste projeto usa os hooks de "${hooksPath}". Chame .devkit/git-hooks/pre-commit de lá, ou a trava do commit não roda.`);
  return { versao: version, novo: jaTinha === null, avisos };
}
