// Um projeto de mentira, com o devkit instalado de verdade, numa pasta temporária.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { instalar } from '../src/instalar.mjs';

export const REGRA = ({ id, titulo = 'Cancelar o pedido', regra = 'O cliente pode cancelar o próprio pedido até 24 horas depois da criação.', status = 'Rascunho', extra = '', prioridade = 'P1' }) => `### ${id} · ${titulo}

**Regra:** ${regra}
**Quem:** Cliente
**Prioridade:** ${prioridade}
**Status:** ${status}
**Origem:** Conversa, 2026-11-20
${extra}${extra ? '\n' : ''}
**Cenários**

Dado que o pedido 1001 existe
Quando Bruno cancela
Então o pedido fica Cancelado
`;

export const DOCUMENTO = ({ titulo = 'Pedidos', prefixo = 'PED', regras = [], abertos = [], termos = [] }) => `# ${titulo}

**Prefixo:** ${prefixo}
**Quem valida:** Ana

## Termos

| Termo | O que é |
|---|---|
${termos.map((t) => `| ${t} | algo |`).join('\n')}

## Regras

${regras.map(REGRA).join('\n')}
## Em aberto

| ID | Regras | O que é | Recomendação | Situação |
|---|---|---|---|---|
${abertos.map((a) => `| ${a.join(' | ')} |`).join('\n')}

## Fora

- Nada.
`;

export const PLANO = ({ linhas = ['| RN-PED-01 | sim | não: sem mudança de tela |'], esboco = 'não: a tela não muda', extra = '' } = {}) => `# Plano: Cancelar pedido

**Tipo:** normal
**Esboço:** ${esboco}

## O que muda

O cliente cancela sozinho.

## Regras e testes

| Regra | API | Tela |
|---|---|---|
${linhas.join('\n')}

## Dados

Coluna nova.

## API

Rota nova.

## Telas e acesso

Não muda.

## Decisões

Nenhuma.

## Riscos

Nenhum.

## Como validar

Cancelar um pedido.

## Fora

Troca.
${extra}`;

export const TAREFAS = ({ tarefas = ['- [ ] T01 [técnica] Criar a coluna', '- [ ] T02 RN-PED-01 Recusar fora do prazo + teste (depois de T01)'], correcoes = ['- Nenhuma'] } = {}) => `# Tarefas: Cancelar pedido

**Issue:** a criar

## Tarefas

${tarefas.join('\n')}

## Correções

${correcoes.join('\n')}

## Onde parei

- Próximo passo: T01
`;

export function projeto(t) {
  const raiz = mkdtempSync(join(tmpdir(), 'devkit-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', CLAUDE_PROJECT_DIR: raiz };
  const p = {
    raiz,
    git: (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }).trim(),
    gitTenta: (...args) => spawnSync('git', args, { cwd: raiz, encoding: 'utf8', env }),
    escrever(caminho, texto) {
      mkdirSync(dirname(join(raiz, caminho)), { recursive: true });
      writeFileSync(join(raiz, caminho), texto);
    },
    ler: (caminho) => readFileSync(join(raiz, caminho), 'utf8'),
    existe: (caminho) => existsSync(join(raiz, caminho)),
    script(nome, ...args) {
      const r = spawnSync(process.execPath, [join(raiz, `.devkit/scripts/${nome}.mjs`), ...args], { cwd: raiz, encoding: 'utf8', env });
      return { saida: r.status, erro: r.stderr, json: r.stdout ? JSON.parse(r.stdout) : null };
    },
    hook(nome, entrada) {
      const r = spawnSync(process.execPath, [join(raiz, `.devkit/hooks/${nome}.mjs`)], { cwd: raiz, encoding: 'utf8', env, input: JSON.stringify({ cwd: raiz, ...entrada }) });
      return { saida: r.status, erro: r.stderr, contexto: r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : null };
    },
    digitar: (prompt) => p.hook('aprovado', { prompt }),
    editar: (caminho) => p.hook('trava-codigo', { tool_name: 'Edit', tool_input: { file_path: join(raiz, caminho) } }),
    rodar: (command) => p.hook('trava-comando', { tool_name: 'Bash', tool_input: { command } }),
    commit(mensagem = 'x') {
      p.git('add', '-A');
      p.git('commit', '-q', '-m', mensagem);
    },
  };
  p.git('init', '-q', '-b', 'main');
  p.git('config', 'user.name', 'Ana Teste');
  p.git('config', 'user.email', 'ana@exemplo.test');
  instalar(raiz, { produto: 'Loja' });
  p.commit('devkit');
  return p;
}

// Leva o projeto até um ponto do caminho, pelos mesmos passos de uma pessoa.
export function ate(t, ponto) {
  const p = projeto(t);
  p.escrever('docs/regras/pedidos.md', DOCUMENTO({ regras: [{ id: 'RN-PED-01' }] }));
  p.script('aprovacao', 'pedir', 'regras', 'RN-PED-01');
  p.digitar('aprovado');
  if (ponto === 'regra') return p;
  p.commit('regras');
  p.pasta = p.script('entrega', 'nova', 'Cancelar pedido').json.pasta;
  p.escrever(`${p.pasta}/plano.md`, PLANO());
  p.escrever(`${p.pasta}/tarefas.md`, TAREFAS());
  if (ponto === 'entrega') return p;
  p.script('aprovacao', 'pedir', 'plano');
  p.digitar('aprovado');
  if (ponto === 'plano') return p;
  p.script('aprovacao', 'pedir', 'tarefas');
  p.digitar('aprovado');
  return p;
}
