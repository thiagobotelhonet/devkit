import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { comBloco, instalar, mesclarHooks } from '../src/instalar.mjs';
import { projeto } from './apoio.mjs';

test('instala tudo, e instalar de novo não muda nada', (t) => {
  const p = projeto(t);
  for (const c of ['CLAUDE.md', '.devkit/config.json', '.devkit/hooks/aprovado.mjs', '.claude/skills/devkit-regras/modelo.md', '.claude/agents/devkit-cerebro.md', 'docs/constitution.md', 'docs/design/identidade.md']) assert.ok(p.existe(c), c);
  assert.equal(p.git('config', 'core.hooksPath'), '.devkit/git-hooks');
  assert.match(p.ler('.gitignore'), /^\.devkit\/saida\/$/m);
  instalar(p.raiz);
  assert.equal(p.git('status', '--porcelain'), '');
  assert.equal(JSON.parse(p.ler('.devkit/config.json')).produto, 'Loja');
});

test('atualizar respeita o que é do projeto e tira o que saiu do kit', (t) => {
  const p = projeto(t);
  p.escrever('docs/constitution.md', 'minha\n');
  p.escrever('CLAUDE.md', `# Meu projeto\n\n${p.ler('CLAUDE.md')}\nfim meu\n`);
  p.escrever('.claude/skills/devkit-antiga/SKILL.md', 'x');
  p.escrever('.claude/skills/minha/SKILL.md', 'x');
  p.escrever('.devkit/config.json', JSON.stringify({ produto: 'Outro', codigo: ['src/'] }));
  instalar(p.raiz);
  assert.equal(p.ler('docs/constitution.md'), 'minha\n');
  assert.match(p.ler('CLAUDE.md'), /^# Meu projeto[\s\S]*fim meu\n$/);
  assert.equal(p.ler('CLAUDE.md').match(/devkit:inicio/g).length, 1);
  assert.ok(!p.existe('.claude/skills/devkit-antiga'));
  assert.ok(p.existe('.claude/skills/minha/SKILL.md'));
  const config = JSON.parse(p.ler('.devkit/config.json'));
  assert.deepEqual([config.produto, config.codigo], ['Outro', ['src/']]);
});

test('hooks do projeto ficam, os do kit não duplicam', () => {
  const kit = [{ evento: 'PreToolUse', matcher: 'Bash', script: 'a.mjs', timeout: 5 }];
  const meu = { model: 'opus', hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'meu.sh' }] }] } };
  const duas = mesclarHooks(mesclarHooks(meu, kit), kit);
  assert.equal(duas.model, 'opus');
  assert.deepEqual(duas.hooks.PreToolUse.map((g) => g.hooks[0].command), ['meu.sh', 'node']);
});

test('bloco do CLAUDE.md sem uma das marcas para, em vez de adivinhar', () => {
  assert.throws(() => comBloco('a\n<!-- devkit:fim -->\n', 'x'), /sem o começo/);
});

test('fora do git não instala', (t) => {
  const pasta = mkdtempSync(join(tmpdir(), 'devkit-sem-git-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  assert.throws(() => instalar(pasta), /não é um repositório/);
});
