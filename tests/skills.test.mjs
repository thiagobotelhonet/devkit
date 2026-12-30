// As skills são texto, e texto envelhece: o que elas citam precisa existir.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { projeto } from './apoio.mjs';

const CORE = join(import.meta.dirname, '..', 'core');
const skills = readdirSync(join(CORE, 'skills'));
const agentes = readdirSync(join(CORE, 'agents')).map((n) => n.replace('.md', ''));
const textos = [
  ...skills.flatMap((s) => readdirSync(join(CORE, 'skills', s)).map((n) => [`${s}/${n}`, readFileSync(join(CORE, 'skills', s, n), 'utf8')])),
  ...agentes.map((a) => [a, readFileSync(join(CORE, 'agents', `${a}.md`), 'utf8')]),
  ['CLAUDE.md', readFileSync(join(CORE, 'projeto/CLAUDE.md'), 'utf8')],
  ['constitution.md', readFileSync(join(CORE, 'projeto/docs/constitution.md'), 'utf8')],
];

test('as nove skills existem, com nome e descrição', () => {
  assert.deepEqual(skills, ['analise', 'conferencia', 'design', 'entrega', 'implementar', 'plano', 'qa', 'regras', 'tarefas'].map((n) => `devkit-${n}`));
  for (const s of skills) {
    const texto = readFileSync(join(CORE, 'skills', s, 'SKILL.md'), 'utf8');
    assert.match(texto, new RegExp(`^---\\nname: ${s}\\ndescription: .{80,}\\n`));
    assert.ok(texto.length < 6000, `${s} passou de 6.000 caracteres (${texto.length})`);
  }
});

test('toda skill, revisor, arquivo e comando citado existe', (t) => {
  const p = projeto(t);
  const uso = Object.fromEntries(['mapa', 'entrega', 'aprovacao', 'licao'].map((n) => [n, spawnSync(process.execPath, [join(p.raiz, `.devkit/scripts/${n}.mjs`)], { cwd: p.raiz, encoding: 'utf8' }).stderr]));
  for (const [nome, texto] of textos) {
    for (const [, s] of texto.matchAll(/`\/(devkit-[a-z]+)`/g)) assert.ok(skills.includes(s), `${nome} cita /${s}`);
    for (const [, a] of texto.matchAll(/subagente `(devkit-[a-z]+)`/g)) assert.ok(agentes.includes(a), `${nome} cita o subagente ${a}`);
    for (const [, script, comando] of texto.matchAll(/\b(mapa|entrega|aprovacao|licao)\.mjs ([a-z-]+)/g)) assert.match(uso[script], new RegExp(`^  ${comando}\\b`, 'm'), `${nome} cita ${script}.mjs ${comando}`);
    for (const [, link] of texto.matchAll(/\]\(([\w-]+\.md)\)/g)) assert.ok(existsSync(join(CORE, 'skills', nome.split('/')[0], link)), `${nome} aponta para ${link}`);
  }
});

test('quem confere só tem ferramenta de leitura', () => {
  for (const a of agentes) assert.match(readFileSync(join(CORE, 'agents', `${a}.md`), 'utf8'), /^tools: Read, Grep, Glob$/m);
});
