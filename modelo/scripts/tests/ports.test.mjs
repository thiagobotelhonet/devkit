import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  LOCAL_PORTS, PORT_BASE, PORT_NAMES, defaultPorts, parseEnv, portsEnvText, portsFrom, readLocalPorts, repoRoot,
  shellOverrides, webEnvValues,
} from '../lib/ports.mjs';

// O bloco de portas do ambiente local (scripts/lib/ports.mjs) é a fonte única das portas do host. O .env as copia; os
// poucos arquivos que não leem o .env (JSON de ferramenta) as trazem escritas e precisam bater com o bloco.

const read = (path) => readFileSync(resolve(repoRoot, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const portOf = (url) => Number(new URL(url).port);
const ports = defaultPorts();

test('cada porta é a base mais um deslocamento próprio, dentro do bloco de 100', () => {
  assert.equal(new Set(PORT_NAMES).size, PORT_NAMES.length);
  assert.equal(new Set(LOCAL_PORTS.map((port) => port.offset)).size, LOCAL_PORTS.length);
  assert.ok(LOCAL_PORTS.every(({ offset }) => Number.isInteger(offset) && offset >= 0 && offset < 100));
  assert.equal(PORT_BASE % 100, 0);
  assert.deepEqual(defaultPorts(31000).API_PORT, 31000 + LOCAL_PORTS.find((port) => port.name === 'API_PORT').offset);
  assert.match(read('scripts/lib/ports.mjs'), new RegExp(`^export const PORT_BASE = ${PORT_BASE};$`, 'm'));
});

test('a porta do ambiente do processo vale mais que a do .env, e a do .env mais que a do bloco', () => {
  const fromFile = portsFrom({ API_PORT: '31002' }, {});
  assert.equal(fromFile.API_PORT, 31002);
  assert.equal(fromFile.FRONT_PORT, ports.FRONT_PORT);
  assert.equal(portsFrom({ API_PORT: '31002' }, { API_PORT: '32002' }).API_PORT, 32002);
});

test('avisa quando a porta do shell passa por cima da do .env', () => {
  assert.deepEqual(shellOverrides({ API_PORT: '31002', FRONT_PORT: '31000' }, { API_PORT: '32002', FRONT_PORT: '31000', OUTRA: '1' }), [
    { name: 'API_PORT', shell: '32002', file: '31002' },
  ]);
  assert.deepEqual(shellOverrides({}, { API_PORT: '32002' }), [], 'sem .env, o shell não passa por cima de nada');
  const dir = mkdtempSync(join(tmpdir(), 'ports-'));
  try {
    const envFile = join(dir, '.env');
    writeFileSync(envFile, 'POSTGRES_PORT=31004\n');
    const avisos = [];
    const lidas = readLocalPorts({ envFile, env: { POSTGRES_PORT: '5432' }, warn: (text) => avisos.push(text) });
    assert.equal(lidas.POSTGRES_PORT, 5432);
    assert.match(avisos.join(''), /POSTGRES_PORT=5432 no shell vale mais que o POSTGRES_PORT=31004 do \.env/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('porta inválida ou repetida para com erro', () => {
  assert.throws(() => portsFrom({ API_PORT: 'abc' }, {}), /API_PORT=abc/);
  assert.throws(() => portsFrom({ API_PORT: '80' }, {}), /1024 a 65535/);
  assert.throws(() => portsFrom({ API_PORT: '70000' }, {}), /1024 a 65535/);
  assert.throws(() => portsFrom({ API_PORT: String(ports.FRONT_PORT) }, {}), /FRONT_PORT e API_PORT/);
});

test('o .env leva o bloco inteiro e é lido de volta, com comentário e CRLF', () => {
  const text = 'POSTGRES_PASSWORD=sintetico\r\n' + portsEnvText(ports);
  assert.deepEqual(portsFrom(parseEnv(text), {}), ports);
  assert.equal(parseEnv(text).POSTGRES_PASSWORD, 'sintetico');
  assert.ok(!Object.keys(parseEnv(text)).some((key) => key.startsWith('#')));
});

test('os endereços do front e do BFF saem das portas', () => {
  const custom = portsFrom({ FRONT_PORT: '31000', KEYCLOAK_PORT: '31003', API_PORT: '31002' }, {});
  assert.deepEqual(webEnvValues(custom), {
    KEYCLOAK_ISSUER: 'http://identity.localhost:31003/realms/devkit-produto',
    KEYCLOAK_NETWORK_URL: 'http://127.0.0.1:31003',
    APP_ORIGIN: 'http://localhost:31000',
    API_URL: 'http://127.0.0.1:31002',
  });
});

test('o Compose publica no host só portas do .env, presas ao loopback e exigidas', () => {
  for (const file of ['compose.yaml']) {
    const text = read(file).replaceAll('\r\n', '\n');
    const published = [...text.matchAll(/^\s*ports:\s*\[(.*)\]\s*$/gm)].flatMap((match) => match[1].split(',').map((entry) => entry.trim()));
    // Também a lista em bloco (ports:, e um "- ..." por linha) e a forma longa (target/published), que o padrão acima não vê.
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      const block = /^(\s*)ports:\s*$/.exec(line);
      if (!block) return;
      for (const item of lines.slice(index + 1)) {
        const entry = /^(\s*)-\s*(.*)$/.exec(item);
        if (!entry || entry[1].length <= block[1].length) break;
        assert.ok(!/^(?:target|published|host_ip|mode|protocol)\s*:/.test(entry[2]), `${file}: use a forma curta "127.0.0.1:\${VARIAVEL:?...}:<porta>", não a longa (${entry[2]})`);
        published.push(entry[2].trim());
      }
    });
    assert.ok(published.length > 0, file);
    for (const entry of published) {
      const host = /^"127\.0\.0\.1:\$\{([A-Z_]+):\?[^}]+\}:\d+"$/.exec(entry);
      assert.ok(host, `${file}: ${entry} precisa ser "127.0.0.1:\${VARIAVEL:?...}:<porta do contêiner>"`);
      assert.ok(PORT_NAMES.includes(host[1]), `${file}: ${host[1]} não é uma porta do bloco`);
    }
    for (const [, name] of text.matchAll(/\$\{([A-Z_]+_PORT)[:}]/g)) assert.ok(PORT_NAMES.includes(name), `${file}: ${name}`);
  }
});

test('os arquivos que não leem o .env trazem as portas do bloco', () => {
  const development = json('back/src/hosts/Host.Api/appsettings.Development.json');
  assert.equal(development.Email.Smtp.Port, ports.MAILPIT_SMTP_PORT);
  assert.equal(portOf(json('back/src/hosts/Host.Api/Properties/launchSettings.json').profiles.http.applicationUrl), ports.API_PORT);

  const launch = Object.fromEntries(json('.claude/launch.json').configurations.map((c) => [c.name, c]));
  assert.equal(launch.admin.port, ports.FRONT_PORT);
  assert.equal(launch['admin-mock'].port, ports.FRONT_PORT);
  const second = launch['admin-mock-second'];
  assert.equal(second.port, ports.FRONT_MOCK_PORT);
  assert.equal(second.runtimeArgs[second.runtimeArgs.indexOf('--port') + 1], String(ports.FRONT_MOCK_PORT));
});
