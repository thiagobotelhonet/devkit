// O ambiente local inteiro num comando: segredos e portas, tema do login, banco, Keycloak, caixa de e-mail, API e o front.
//   node scripts/ambiente.mjs subir [--sem-front]   sobe o que falta; pode repetir quando quiser
//   node scripts/ambiente.mjs subir --compilado     troca o front pelo compilado, igual ao publicado, no mesmo endereço
//   node scripts/ambiente.mjs estado                diz o que está no ar e os endereços
//   node scripts/ambiente.mjs parar                 para tudo; os dados ficam
//   node scripts/ambiente.mjs apagar --sim          para tudo e apaga o banco e os segredos locais
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { providerJarName } from './lib/login-theme.mjs';
import { localAddresses, readLocalPorts, REALM, repoRoot } from './lib/ports.mjs';

const windows = process.platform === 'win32';
const at = caminho => resolve(repoRoot, caminho);
const FRONT_PID = at('.local/front.pid');
const FRONT_LOG = at('.local/front.log');
const TEMA = at(`.local/keycloak-providers/${providerJarName}`);

class Parou extends Error {}

/** Roda um comando e mostra a saída só quando ele falha: a espera fica legível. */
function rodar(titulo, comando, args, { cwd = repoRoot, mostrar = false } = {}) {
  const inicio = Date.now();
  return new Promise((ok, falha) => {
    const filho = spawn(comando, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: windows && comando === 'corepack', windowsHide: true });
    let saida = '';
    for (const canal of [filho.stdout, filho.stderr]) canal.on('data', parte => { saida += parte; if (mostrar) process.stdout.write(parte); });
    filho.on('error', erro => falha(new Parou(`${titulo}: ${erro.message}`)));
    filho.on('close', codigo => {
      if (codigo !== 0) return falha(new Parou(`${titulo}: falhou.\n${saida.trim().split('\n').slice(-40).join('\n')}`));
      console.log(`  ${titulo}: pronto (${Math.round((Date.now() - inicio) / 1000)} s)`);
      ok(saida);
    });
  });
}
const script = (titulo, nome, args = []) => rodar(titulo, process.execPath, [at(`scripts/${nome}`), ...args]);
const pnpm = (titulo, args, cwd) => rodar(titulo, 'corepack', ['pnpm', ...args], { cwd });

/** A data de mudança mais nova de um caminho, sem as pastas geradas. */
function maisNovo(caminho) {
  const info = statSync(caminho);
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(0, ...readdirSync(caminho).filter(nome => !/^(node_modules|dist.*|\.vite|\.keycloakify)$/.test(nome)).map(nome => maisNovo(join(caminho, nome))));
}
const falta = (gerado, ...fontes) => !existsSync(gerado) || fontes.some(fonte => maisNovo(fonte) > statSync(gerado).mtimeMs);

async function responde(url) {
  try { return (await fetch(url, { signal: AbortSignal.timeout(2000), redirect: 'manual' })).status < 500; } catch { return false; }
}

/** O processo do front que este script subiu, ou null. Confere o comando: o número pode já ser de outro programa. */
function frontVivo() {
  if (!existsSync(FRONT_PID)) return null;
  const pid = Number(readFileSync(FRONT_PID, 'utf8'));
  if (!Number.isInteger(pid) || pid <= 1) return null;
  if (windows) return spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/NH'], { encoding: 'utf8' }).stdout?.includes(String(pid)) ? pid : null;
  const comando = spawnSync('ps', ['-o', 'args=', '-p', String(pid)], { encoding: 'utf8' }).stdout ?? '';
  return /vite|pnpm|srvx/.test(comando) ? pid : null;
}

function pararFront() {
  const pid = frontVivo();
  if (pid && windows) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
  else if (pid) try { process.kill(-pid); } catch {}
  rmSync(FRONT_PID, { force: true });
  return pid !== null;
}

/** O front compilado é o que vai para produção: servido pelo srvx, com os cabeçalhos de segurança e sem recarga ao salvar. */
async function subirFront(endereco, { compilado }) {
  if (compilado) pararFront();
  if (await responde(`${endereco}/login`)) {
    if (compilado) throw new Parou(`front: já há um no ar em ${endereco}, que este comando não subiu. Pare o outro e rode de novo.`);
    if (!frontVivo()) console.log(`  front: já há um no ar em ${endereco}, que este comando não subiu`);
    else console.log('  front: já estava no ar');
    return;
  }
  pararFront();
  if (compilado) await pnpm('front compilado', ['build'], at('admin'));
  const log = openSync(FRONT_LOG, 'w');
  const servidor = compilado
    ? [at('admin/node_modules/srvx/bin/srvx.mjs'), 'serve', '--prod', '--entry', 'dist/server/server.js', '--static', '../client', '--host', 'localhost', '--port', new URL(endereco).port]
    : [at('admin/node_modules/vite/bin/vite.js'), 'dev'];
  const filho = spawn(process.execPath, servidor, { cwd: at('admin'), detached: true, stdio: ['ignore', log, log], windowsHide: true });
  filho.unref();
  writeFileSync(FRONT_PID, String(filho.pid));
  for (let tentativa = 0; tentativa < 90; tentativa++) {
    if (await responde(`${endereco}/login`)) return console.log(`  front: pronto (${tentativa} s)`);
    await new Promise(fim => setTimeout(fim, 1000));
  }
  throw new Parou(`front: não respondeu em 90 segundos. Veja ${FRONT_LOG}.`);
}

function mostrarEnderecos(enderecos) {
  console.log(`
  Sistema        ${enderecos.front}
  Entrar com     developer@example.test, senha em .env (DEV_ADMIN_PASSWORD)
  API            ${enderecos.api}/scalar
  Keycloak       ${new URL(enderecos.issuer).origin}
  E-mails        ${enderecos.mailpit}`);
}

async function subir({ comFront, compilado }) {
  if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) throw new Parou('O Docker não respondeu: abra o Docker e rode de novo.');
  const inicio = Date.now();
  console.log('Subindo o ambiente local. A primeira vez baixa as imagens e demora mais.');
  await script('segredos e portas', 'init-local.mjs');
  const portas = readLocalPorts();
  const enderecos = localAddresses(portas);

  let temaNovo = false;
  const front = async () => {
    if (falta(at('admin/node_modules/.modules.yaml'), at('admin/pnpm-lock.yaml'))) await pnpm('pacotes do front', ['install', '--frozen-lockfile'], at('admin'));
    if (falta(TEMA, at('admin/keycloak-theme'), at('admin/src/styles.css'))) {
      await script('tema do login', 'build-login-theme.mjs');
      temaNovo = true;
    }
  };
  const [, jaNoAr] = await Promise.all([front(), responde(`${enderecos.keycloak}/realms/${REALM}`), rodar('imagem da API', 'docker', ['compose', 'build', '--quiet', 'migrate'])]);
  await rodar('contêineres', 'docker', ['compose', 'up', '-d', '--quiet-pull']);
  if (temaNovo && jaNoAr) await rodar('Keycloak com o tema novo', 'docker', ['compose', 'up', '-d', '--no-deps', '--force-recreate', 'keycloak']);
  await script('API e Keycloak respondendo', 'wait-local.mjs');
  await script('conta de desenvolvimento', 'bootstrap-local.mjs');
  if (comFront) await subirFront(enderecos.front, { compilado });
  console.log(`\nNo ar em ${Math.round((Date.now() - inicio) / 1000)} s.`);
  mostrarEnderecos(enderecos);
  if (!comFront) console.log('\n  Falta o front: cd admin && corepack pnpm dev');
}

async function estado() {
  const enderecos = localAddresses(readLocalPorts());
  const [api, keycloak, mailpit, front] = await Promise.all([
    responde(`${enderecos.api}/health/ready`), responde(`${enderecos.keycloak}/realms/${REALM}`), responde(enderecos.mailpit), responde(`${enderecos.front}/login`),
  ]);
  for (const [nome, no] of Object.entries({ front, api, keycloak, 'e-mails': mailpit })) console.log(`  ${nome.padEnd(9)} ${no ? 'no ar' : 'parado'}`);
  mostrarEnderecos(enderecos);
  if (!(front && api && keycloak && mailpit)) process.exitCode = 1;
}

async function parar() {
  if (pararFront()) console.log('  front: parado');
  await rodar('contêineres', 'docker', ['compose', '--profile', 'setup', 'down']);
}

async function apagar(confirmado) {
  if (!confirmado) throw new Parou('Isto apaga o banco local, as contas do Keycloak local e os segredos. Para confirmar: node scripts/ambiente.mjs apagar --sim');
  pararFront();
  if (existsSync(at('.env'))) await rodar('contêineres e banco', 'docker', ['compose', '--profile', 'setup', 'down', '--volumes']);
  // O tema do login já montado fica: não tem segredo e demora para montar de novo.
  const doLocal = existsSync(at('.local')) ? readdirSync(at('.local')).filter(nome => !['keycloak-providers', 'mvn-docker'].includes(nome)) : [];
  for (const caminho of [...doLocal.map(nome => `.local/${nome}`), '.env', 'admin/.env']) rmSync(at(caminho), { recursive: true, force: true });
  console.log('  segredos locais: apagados');
}

const [comando, ...opcoes] = process.argv.slice(2);
const comandos = {
  subir: { aceita: ['--sem-front', '--compilado'], faz: () => subir({ comFront: !opcoes.includes('--sem-front'), compilado: opcoes.includes('--compilado') }) },
  estado: { aceita: [], faz: estado },
  parar: { aceita: [], faz: parar },
  apagar: { aceita: ['--sim'], faz: () => apagar(opcoes.includes('--sim')) },
};
const escolhido = Object.hasOwn(comandos, comando ?? '') ? comandos[comando] : null;
if (!escolhido || opcoes.some(opcao => !escolhido.aceita.includes(opcao))) {
  console.error('Uso: node scripts/ambiente.mjs subir [--sem-front | --compilado] | estado | parar | apagar --sim');
  process.exitCode = 2;
} else {
  try {
    await escolhido.faz();
  } catch (erro) {
    if (!(erro instanceof Parou)) throw erro;
    console.error(erro.message);
    process.exitCode = 1;
  }
}
