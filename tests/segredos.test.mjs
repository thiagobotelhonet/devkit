import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { segredoNaLinha, segredoNoNome } from '../core/scripts/lib/segredos.mjs';
import { projeto } from './apoio.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
// Montados em partes: inteiros, eles mesmos pareceriam segredo para quem varre este repositório.
const DO_GITHUB = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
const DA_AWS = `AKIA${'Q7RT2ZXP'.repeat(2)}`;
const PRIVADA = `-----BEGIN RSA ${'PRIVATE'} KEY-----`;

test('acha o segredo pelo formato, pelo nome do campo e pelo endereço', () => {
  for (const linha of [
    `const t = "${DO_GITHUB}"`,
    `aws = ${DA_AWS}`,
    PRIVADA,
    '  "ClientSecret": "q8Zr1Lw0Tn5Xv7Bk"',
    'SMTP_PASSWORD=Tr0c4r-Depois9',
    'var c = "Host=db;Username=app;Password=x9Kd82mQpLz4;Ssl=true";',
    'url: postgres://app:x9Kd82mQpLz4@db.interno:5432/loja',
    "senha: 'Admin@2026'",
  ])
    assert.ok(segredoNaLinha('back/src/appsettings.json', linha), linha);
});

test('referência, exemplo, frase e nome de campo não são segredo', () => {
  for (const linha of [
    'KEYCLOAK_CLIENT_SECRET=${CLIENT_SECRET}',
    '"password": "<sua senha>"',
    'const secret = process.env.API_SECRET2',
    'password: "Esqueceu sua senha?"',
    'public string Token2 { get; init; }',
    'var token = await LerToken2Async(request);',
    'tokenKey: "loja-web.sessao"',
    'https://exemplo.com.br:8080/senha@ajuda',
  ])
    assert.equal(segredoNaLinha('back/src/A.cs', linha), null, linha);
});

test('no teste, a senha inventada passa e o formato de chave de verdade não', () => {
  assert.equal(segredoNaLinha('back/tests/LoginTests.cs', 'Password = "q8Zr1Lw0Tn5Xv7Bk"'), null);
  assert.equal(segredoNaLinha('back/tests/LoginTests.cs', `Token = "${DO_GITHUB}"`), 'token do GitHub');
});

test('arquivo de senha é barrado pelo nome; o de exemplo passa', () => {
  for (const nome of ['.env', 'admin/.env.local', 'admin/.env.production', 'admin/.env.mock.local', 'infra/api.pem', 'infra/id_rsa']) assert.ok(segredoNoNome(nome), nome);
  for (const nome of ['.env.example', 'admin/.env.mock', 'docs/regras/env.md', 'admin/src/key.ts']) assert.equal(segredoNoNome(nome), null, nome);
});

test('o commit com segredo é barrado sem mostrar o valor, e a marca libera a linha', (t) => {
  const p = projeto(t);
  p.escrever('docs/anotacoes.md', `# Anotações\n\ntudo certo\nchave: ${DO_GITHUB}\n`);
  p.git('add', '-A');
  const barrado = p.gitTenta('commit', '-m', 'x');
  assert.equal(barrado.status, 1);
  assert.match(barrado.stderr, /docs\/anotacoes\.md:4: parece token do GitHub/);
  assert.ok(!barrado.stderr.includes(DO_GITHUB));

  p.escrever('docs/anotacoes.md', `# Anotações\n\ntudo certo\nchave: ${DO_GITHUB} <!-- sem segredo: exemplo da documentação -->\n`);
  p.git('add', '-A');
  assert.equal(p.gitTenta('commit', '-m', 'x').status, 0);
});

test('só conta o que entra: tirar o segredo de um arquivo antigo passa', (t) => {
  const p = projeto(t);
  p.escrever('docs/velho.md', `chave: ${DO_GITHUB}\n`);
  p.git('add', '-A');
  p.git('commit', '--no-verify', '-m', 'antigo');
  p.escrever('docs/velho.md', 'chave: no cofre\n+++ b/outro.md\n');
  p.git('add', '-A');
  assert.equal(p.gitTenta('commit', '-m', 'x').status, 0);
});

test('nada no devkit nem no projeto inicial parece segredo', () => {
  const arquivos = execFileSync('git', ['ls-files', '-z', 'core', 'modelo', 'src', 'provas'], { cwd: RAIZ, encoding: 'utf8' }).split('\0').filter(Boolean);
  const achados = arquivos.flatMap((nome) => {
    const linhas = readFileSync(join(RAIZ, nome), 'utf8').split('\n');
    return [segredoNoNome(nome) && nome, ...linhas.map((l, i) => segredoNaLinha(nome, l) && `${nome}:${i + 1}`)].filter(Boolean);
  });
  assert.deepEqual(achados, []);
});
