// A prova do projeto inicial: cria um projeto do zero, põe dois cadastros nele, roda todos os testes, sobe o ambiente, usa
// o sistema no navegador e experimenta os outros geradores de código. Apaga tudo no fim; se algo falhar, a pasta fica para olhar.
//   node provas/projeto/rodar.mjs
// Precisa do Docker aberto, do SDK do .NET e do Chromium do Playwright. Leva uns sete minutos.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { novo } from '../../src/novo.mjs';

const raiz = mkdtempSync(join(tmpdir(), 'devkit-prova-'));
const projeto = join(raiz, 'projeto');
const inicio = Date.now();
const segundos = (desde) => `${Math.round((Date.now() - desde) / 1000)} s`;
let falhas = 0;

/** Um passo: mostra o resumo quando passa e o fim da saída quando falha. */
function passo(titulo, comando, args, { pasta = '.', resumo } = {}) {
  const comeco = Date.now();
  return new Promise((ok) => {
    const filho = spawn(comando, args, { cwd: join(projeto, pasta), env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_CLI_UI_LANGUAGE: 'en' } });
    let saida = '';
    for (const canal of [filho.stdout, filho.stderr]) canal.on('data', (parte) => (saida += parte));
    filho.on('error', (erro) => (saida += erro.message));
    filho.on('close', (codigo) => {
      const passou = codigo === 0;
      if (!passou) falhas++;
      console.log(`${passou ? 'PASSOU' : 'FALHOU'}  ${titulo} (${segundos(comeco)})${passou && resumo ? `: ${resumo(saida)}` : ''}`);
      if (!passou) console.log(saida.trim().split('\n').slice(-40).join('\n'));
      ok(passou);
    });
  });
}
const script = (titulo, nome, ...args) => passo(titulo, process.execPath, [`scripts/${nome}`, ...args]);
const somaDotnet = (saida) => `${[...saida.matchAll(/Passed:\s+(\d+)/g)].reduce((soma, m) => soma + Number(m[1]), 0)} testes`;
const achado = (padrao) => (saida) => saida.match(padrao)?.[0].trim().replace(/\s+/g, ' ') ?? '';

const { nomes, avisos, commit } = novo(projeto, { produto: 'Prova Completa' });
const solucao = `${nomes.pascal}.slnx`;
console.log(`Projeto criado em ${projeto} (${segundos(inicio)}).`);
if (avisos.length || !commit) {
  falhas++;
  console.log(`FALHOU  criação: ${avisos.join(' ')}`);
}

// Um cadastro com módulo só dele e outro, feminino e com nome composto, num módulo com outro nome. Entram antes de tudo: os
// testes, o ambiente e o navegador abaixo já rodam com eles.
async function cadastros() {
  for (const args of [
    ['Customer', '--singular', 'cliente', '--plural', 'clientes', '--icone', 'UsersIcon'],
    ['PaymentMethod', '--module', 'Finance', '--singular', 'forma de pagamento', '--plural', 'formas de pagamento', '--feminino'],
  ]) if (!(await script(`cadastro: ${args[0]}`, 'new-cadastro.mjs', ...args))) return false;
  return (await script('migrações e contrato dos cadastros', 'api-sync.mjs', '--migration', 'Customers', 'AddCustomers', '--migration', 'Finance', 'AddPaymentMethods'))
    // Sem a trava do commit: aqui se prova o modelo, não o processo, que tem os testes dele em tests/.
    && passo('cadastros gravados no git', 'sh', ['-c', 'git add -A && git commit --no-verify -qm "feat: cadastros da prova"']);
}
if (!(await cadastros())) {
  console.log(`A pasta ficou em ${projeto}.`);
  process.exit(1);
}

// Os testes do back criam e apagam contêineres, e a cada um o Chrome vê a rede mudar e derruba o que está carregando
// (ERR_NETWORK_CHANGED). O ambiente sobe junto com eles, mas o navegador só começa quando eles acabam.
async function noNavegador(back) {
  const pronto = (await script('ambiente local no ar', 'ambiente.mjs', 'subir')) && (await passo('pacotes do e2e', 'corepack', ['pnpm', 'install', '--frozen-lockfile'], { pasta: 'e2e' }));
  await back;
  if (!pronto) return;
  await script('login de ponta a ponta', 'smoke-oidc.mjs', '--web');
  await passo('testes no navegador', 'corepack', ['pnpm', 'test'], { pasta: 'e2e', resumo: achado(/\d+ passed.*/) });
  // O painel de desenvolvimento não manda os cabeçalhos de segurança: os mesmos testes, agora no que vai para produção.
  if (await script('painel compilado no ar', 'ambiente.mjs', 'subir', '--compilado')) await passo('testes no navegador, painel compilado', 'corepack', ['pnpm', 'test'], { pasta: 'e2e', resumo: achado(/\d+ passed.*/) });
}

const back = passo('testes do back', 'dotnet', ['test', solucao], { pasta: 'back', resumo: somaDotnet });
await Promise.all([
  passo('testes dos scripts', process.execPath, ['--test', 'scripts/tests/*.test.mjs'], { resumo: achado(/pass \d+/) }),
  noNavegador(back),
]);
await passo('nada mudou no git depois de tudo rodar', 'sh', ['-c', 'test -z "$(git status --porcelain)" || { git status --short; exit 1; }']);
await script('ambiente parado', 'ambiente.mjs', 'parar');

// Os dois tipos de módulo, cada um com uma escrita e uma leitura. O de negócio não sobe a API sozinho (docs/padroes/back.md),
// por isso só os testes que não a sobem rodam aqui.
async function geradores() {
  for (const args of [
    ['new-module.mjs', 'ProofSettings', '--kind', 'platform'], ['new-module.mjs', 'ProofOrders', '--kind', 'business', '--screen', 'proof-orders.list'],
    ['new-use-case.mjs', 'ProofSettings', 'RenameProofSetting', '--write'], ['new-use-case.mjs', 'ProofSettings', 'GetProofSetting', '--read'],
    ['new-use-case.mjs', 'ProofOrders', 'CancelProofOrder', '--write'], ['new-use-case.mjs', 'ProofOrders', 'GetProofOrder', '--read'],
  ]) if (!(await script(`gerador: ${args.slice(0, 3).join(' ')}`, ...args))) return;
  if (!(await passo('o código gerado compila', 'dotnet', ['build', solucao], { pasta: 'back' }))) return;
  await Promise.all(['Tests.Unit', 'Tests.Architecture'].map((t) => passo(`${t} com o código gerado`, 'dotnet', ['test', `tests/${t}`, '--no-build'], { pasta: 'back', resumo: somaDotnet })));
}
await Promise.all([passo('admin: estilo, contraste, tipos, testes e build', 'corepack', ['pnpm', 'verify'], { pasta: 'admin', resumo: achado(/Tests\s+\d+ passed/) }), geradores()]);

console.log(`\n${falhas ? `${falhas} passo(s) falharam` : 'Tudo passou'} em ${segundos(inicio)}.`);
await script('ambiente apagado', 'ambiente.mjs', 'apagar', '--sim');
if (falhas) console.log(`A pasta ficou em ${projeto}.`);
else {
  rmSync(raiz, { recursive: true, force: true });
  for (const args of [['image', 'rm', `${nomes.slug}-local:local`], ['volume', 'rm', `${nomes.slug}-m2`]]) spawn('docker', args, { stdio: 'ignore' });
}
process.exitCode = falhas ? 1 : 0;
