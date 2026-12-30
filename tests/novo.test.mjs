import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { MODELO, arquivosDoModelo, baseDasPortas, mudarPortas, nomesDoProduto, novo, refazerHash, trocarNome } from '../src/novo.mjs';

const git = (pasta, ...args) => execFileSync('git', args, { cwd: pasta, encoding: 'utf8' }).trim();

function pasta(t) {
  const raiz = mkdtempSync(join(tmpdir(), 'devkit-novo-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  for (const [nome, valor] of Object.entries({ GIT_CONFIG_GLOBAL: join(raiz, 'gitconfig'), GIT_CONFIG_SYSTEM: '/dev/null' })) {
    const antes = process.env[nome];
    process.env[nome] = valor;
    t.after(() => (antes === undefined ? delete process.env[nome] : (process.env[nome] = antes)));
  }
  writeFileSync(join(raiz, 'gitconfig'), '[user]\n\tname = Ana Teste\n\temail = ana@example.test\n');
  return join(raiz, 'projeto');
}

test('cria o projeto com o nome trocado em tudo, o devkit instalado e um commit só', (t) => {
  const destino = pasta(t);
  const r = novo(destino, { produto: 'Gestão de Frotas', artigo: 'a', pacotes: false });
  const ler = (c) => readFileSync(join(destino, c), 'utf8');
  assert.deepEqual(r.avisos, []);
  assert.equal(r.commit, true);
  assert.equal(git(destino, 'status', '--porcelain'), '');
  assert.equal(git(destino, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(git(destino, 'branch', '--show-current'), 'main');
  assert.throws(() => git(destino, 'grep', '-iE', 'devkit[ ._-]?produto'), 'sobrou o nome de exemplo');
  const arquivos = git(destino, 'ls-files').split('\n');
  assert.deepEqual(arquivos.filter((a) => /devkit[ ._-]?produto|(^|\/)(node_modules|bin|obj|dist|\.env)(\/|$)/i.test(a)), []);
  for (const a of ['back/GestaoDeFrotas.slnx', '.gitignore', 'admin/.gitignore', '.claude/skills/devkit-regras/SKILL.md', '.devkit/config.json', 'docs/constitution.md', 'docs/regras/autenticacao.md', 'docs/padroes/back.md']) assert.ok(arquivos.includes(a), a);
  assert.match(ler('CLAUDE.md'), /^# Gestão de Frotas[\s\S]*## Como se trabalha aqui/);
  assert.match(ler('docs/design/identidade.md'), /paleta neutra/);
  assert.throws(() => git(destino, 'grep', '-inE', '(^|[^[:alpha:]])(ao|pelo|do|no|o) Gestão de Frotas'), 'artigo masculino antes de nome feminino');
  assert.match(ler('scripts/lib/ports.mjs'), new RegExp(`^export const PORT_BASE = ${r.base};$`, 'm'));
  assert.equal(JSON.parse(ler('.claude/launch.json')).configurations[0].port, r.base);
  // Os documentos que nascem no projeto passam na conferência do próprio devkit.
  const mapa = JSON.parse(execFileSync(process.execPath, ['.devkit/scripts/mapa.mjs', 'checar'], { cwd: destino, encoding: 'utf8' }));
  assert.deepEqual(mapa.problemas, []);
  execFileSync(process.execPath, ['--test', 'scripts/tests/*.test.mjs'], { cwd: destino, stdio: 'ignore', env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
});

test('nome feminino leva o artigo certo nos textos', () => {
  const nomes = nomesDoProduto('Loja Sul');
  assert.equal(trocarNome('Sem acesso ao Devkit Produto. O Devkit Produto caiu; saia do Devkit Produto. Ele vê o DevkitProduto.', nomes, 'a'), 'Sem acesso à Loja Sul. A Loja Sul caiu; saia da Loja Sul. Ele vê o LojaSul.');
  assert.equal(trocarNome('Sem acesso ao {appConfig.name}', nomes, 'a'), 'Sem acesso à {appConfig.name}');
  assert.equal(trocarNome('Sem acesso ao Devkit Produto', nomes), 'Sem acesso ao Loja Sul');
});

test('recusa pasta com coisa dentro, pasta do devkit e nome que não serve', (t) => {
  const destino = pasta(t);
  mkdirSync(destino);
  writeFileSync(join(destino, 'meu.txt'), 'x');
  assert.throws(() => novo(destino, { produto: 'Loja' }), /não está vazia/);
  assert.deepEqual(readdirSync(destino), ['meu.txt']);
  assert.throws(() => novo(join(MODELO, '..', 'x'), { produto: 'Loja' }), /fora da pasta do devkit/);
  for (const ruim of ['', '9 Vidas', 'X', 'Loja/Sul', 'Keycloak', 'Devkit Produto', 'a'.repeat(41)]) assert.throws(() => nomesDoProduto(ruim), /--produto/, ruim);
  assert.throws(() => novo(join(destino, 'b'), { produto: 'Loja', portaBase: 24050 }), /--portas/);
  assert.throws(() => novo(join(destino, 'b'), { produto: 'Loja', artigo: 'x' }), /--artigo/);
});

test('o nome vira as formas que cada lugar pede', () => {
  assert.deepEqual(nomesDoProduto('  Gestão  de Frotas '), {
    exibido: 'Gestão de Frotas', slug: 'gestao-de-frotas', pascal: 'GestaoDeFrotas', camel: 'gestaoDeFrotas', snake: 'gestao_de_frotas', constante: 'GESTAO_DE_FROTAS', junto: 'gestaodefrotas',
  });
  assert.equal(trocarNome('DEVKIT_PRODUTO DevkitProduto Devkit Produto devkit-produto', nomesDoProduto('Loja Sul')), 'LOJA_SUL LojaSul Loja Sul loja-sul');
});

test('as portas mudam de bloco, e o hash do tema acompanha o nome', () => {
  assert.equal(baseDasPortas('loja') % 100, 0);
  assert.equal(mudarPortas('http://localhost:25202 "port": 25200, porta 25200, localhost:8080', 25200, 21000), 'http://localhost:21002 "port": 21000, porta 25200, localhost:8080');
  const tema = readFileSync(join(MODELO, 'admin/keycloak-theme/src/kc.gen.tsx'), 'utf8');
  assert.equal(refazerHash(tema), tema, 'o hash do modelo é o que o Keycloakify calcula');
  assert.notEqual(refazerHash(trocarNome(tema, nomesDoProduto('Loja'))).split('\n')[1], tema.split('\n')[1]);
});

test('o modelo só leva o que está no git, sem citar documento que não existe', () => {
  const raiz = join(MODELO, '..');
  const noDisco = arquivosDoModelo().map((a) => relative(raiz, a).replaceAll('\\', '/')).sort();
  const noGit = new Set(git(raiz, 'ls-files', '-co', '--exclude-standard', 'modelo').split('\n'));
  assert.deepEqual(noDisco.filter((a) => !noGit.has(a)), []);
  const texto = arquivosDoModelo().filter((a) => !/\.(svg|png|woff2|lock\.json|yaml)$/.test(a)).map((a) => [relative(MODELO, a), readFileSync(a, 'utf8')]);
  const existe = new Set([...noDisco.map((a) => a.slice('modelo/'.length)), 'docs/constitution.md', 'docs/regras/README.md']);
  const quebrados = texto.flatMap(([arquivo, s]) => [...s.matchAll(/(?<![\w/.-])(?:back\/|admin\/)?docs\/[\w./-]+\.md/g)].map((m) => m[0]).filter((d) => !existe.has(d)).map((d) => `${arquivo}: ${d}`));
  assert.deepEqual(quebrados, []);
});

test('todo código de regra e de padrão citado no modelo existe nos documentos', () => {
  const indice = readFileSync(join(MODELO, 'docs/padroes/indice.md'), 'utf8');
  const definidos = new Set([...indice.matchAll(/^\| `?([A-Z]+(?:-[A-Z]+)?-\d+)`? \|/gm)].map((m) => m[1]));
  const regras = new Set(['autenticacao', 'usuarios'].flatMap((n) => [...readFileSync(join(MODELO, `docs/regras/${n}.md`), 'utf8').matchAll(/^### (RN-[A-Z]+-\d+) /gm)].map((m) => m[1])));
  const faltam = new Set();
  for (const arquivo of arquivosDoModelo().filter((a) => !/packages\.lock\.json$|pnpm-lock|LICENSE/.test(a))) {
    const s = readFileSync(arquivo, 'utf8');
    for (const [codigo] of s.matchAll(/\b(?:ADR|DB-API|DB-WEB|NET|ARQ|EXT|SEG|TST|FRM|CMP|TAB|MOD|ROT|IDI|COR|AMB|FMT|NOM|API|HEU|SAP|TAP|SMO|USA|UX)-\d+\b/g)) if (!definidos.has(codigo)) faltam.add(`${relative(MODELO, arquivo)}: ${codigo}`);
    for (const [codigo] of s.matchAll(/\bRN-(?:AUT|UP)-\d{2}\b/g)) if (!regras.has(codigo)) faltam.add(`${relative(MODELO, arquivo)}: ${codigo}`);
  }
  assert.deepEqual([...faltam], []);
});
