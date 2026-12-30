// Só desenvolvimento. O Keycloak importa o realm uma vez, na criação, e o init-local.mjs não regera o realm local quando o
// .env existe. Num ambiente provisionado antes de uma mudança no realm, este script leva ao Keycloak o que o realm
// de referência fixa: tema, idioma, prazos, bloqueio, política de senha, ações obrigatórias, os fluxos devkit-produto-browser e
// devkit-produto-reset-credentials, o console de conta fechado e os papéis padrão sem ele. O código continua fora do login local
// (RN-AUT-09). Usa o kcadm do próprio contêiner, como o update-local-web-client.mjs. Pode rodar mais de uma vez.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realmUpdate } from './lib/keycloak-realm.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const realmName = 'devkit-produto';
const update = realmUpdate(JSON.parse(readFileSync(resolve(root, 'infra/keycloak/realm.json'), 'utf8')), { otp: false });

// A senha do administrador vem do ambiente do próprio contêiner e o JSON vai pela entrada padrão: nenhum dos dois aparece
// na linha de comando.
const login = '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master '
  + '--user bootstrap-admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null';
const quote = value => `'${String(value).replace(/'/g, `'\\''`)}'`;
function kcadm(args, input) {
  const command = `${login} && /opt/keycloak/bin/kcadm.sh ${args.map(quote).join(' ')} -r ${realmName}`;
  return execFileSync('docker', ['compose', 'exec', '-T', 'keycloak', 'bash', '-c', command],
    { cwd: root, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
}
const json = (args, input) => JSON.parse(kcadm(args, input) || 'null');
const flowPath = alias => encodeURIComponent(alias);

// 1. Valores de topo, menos os fluxos, que só podem ser escolhidos depois de existirem. Os atributos vão juntos com os
// que o realm já tem, para nenhum outro atributo depender de como o Keycloak trata o mapa no update.
const { browserFlow, resetCredentialsFlow, ...fields } = update.realm;
// O realm inteiro: o --fields attributes não devolve atributo com ponto no nome.
const { attributes: currentAttributes } = json(['get', `realms/${realmName}`]) ?? {};
kcadm(['update', `realms/${realmName}`, '-f', '-'], JSON.stringify({ ...fields, attributes: { ...currentAttributes, ...fields.attributes } }));

// 2. Ações obrigatórias: o realm local antigo tem a lista vazia, e o update do realm não mexe nelas.
const registered = json(['get', 'authentication/required-actions']).map(action => action.alias);
for (const action of update.requiredActions) {
  if (!registered.includes(action.alias))
    kcadm(['create', 'authentication/register-required-action', '-f', '-'], JSON.stringify({ providerId: action.providerId, name: action.name }));
  kcadm(['update', `authentication/required-actions/${action.alias}`, '-f', '-'],
    JSON.stringify({ alias: action.alias, name: action.name, providerId: action.providerId, enabled: action.enabled, defaultAction: action.defaultAction, priority: action.priority }));
}

// 3. Fluxos: cria o que falta, na ordem do realm de referência, e acerta a exigência de cada passo.
const existing = () => json(['get', 'authentication/flows']).map(flow => flow.alias);
const subflowParents = new Map(update.flows.flatMap(flow => flow.authenticationExecutions
  .filter(execution => execution.authenticatorFlow).map(execution => [execution.flowAlias, flow.alias])));
for (const flow of update.flows.filter(f => f.topLevel)) {
  if (existing().includes(flow.alias)) continue;
  kcadm(['create', 'authentication/flows', '-f', '-'],
    JSON.stringify({ alias: flow.alias, description: flow.description, providerId: 'basic-flow', topLevel: true, builtIn: false }));
}
function addSteps(flow) {
  const current = json(['get', `authentication/flows/${flowPath(flow.alias)}/executions`]);
  for (const step of [...flow.authenticationExecutions].sort((a, b) => a.priority - b.priority)) {
    const present = current.some(c => step.authenticatorFlow ? c.displayName === step.flowAlias : c.providerId === step.authenticator);
    if (present) continue;
    if (step.authenticatorFlow) {
      const child = update.flows.find(f => f.alias === step.flowAlias);
      kcadm(['create', `authentication/flows/${flowPath(flow.alias)}/executions/flow`, '-f', '-'],
        JSON.stringify({ alias: child.alias, description: child.description, provider: 'registration-page-form', type: 'basic-flow' }));
    } else {
      kcadm(['create', `authentication/flows/${flowPath(flow.alias)}/executions/execution`, '-f', '-'], JSON.stringify({ provider: step.authenticator }));
    }
  }
  for (const child of flow.authenticationExecutions.filter(s => s.authenticatorFlow))
    addSteps(update.flows.find(f => f.alias === child.flowAlias));
}
for (const flow of update.flows.filter(f => f.topLevel)) addSteps(flow);

// Exigência e configuração de cada passo, nos fluxos de topo (a lista vem com os subfluxos e os passos deles, em ordem).
// O dono de cada passo é procurado só no fluxo de topo e nos subfluxos dele, para um autenticador repetido em outro fluxo
// não receber a exigência errada.
const familyOf = alias => [alias, ...[...subflowParents].filter(([, parent]) => parent === alias).flatMap(([child]) => familyOf(child))];
for (const flow of update.flows.filter(f => f.topLevel)) {
  const family = familyOf(flow.alias);
  for (const current of json(['get', `authentication/flows/${flowPath(flow.alias)}/executions`])) {
    const owner = update.flows.find(f => family.includes(f.alias)
      && f.authenticationExecutions.some(s => s.authenticatorFlow ? s.flowAlias === current.displayName : s.authenticator === current.providerId));
    const step = owner?.authenticationExecutions.find(s => s.authenticatorFlow ? s.flowAlias === current.displayName : s.authenticator === current.providerId);
    if (!step) continue;
    if (current.requirement !== step.requirement)
      kcadm(['update', `authentication/flows/${flowPath(flow.alias)}/executions`, '-f', '-'], JSON.stringify({ ...current, requirement: step.requirement }));
    if (step.authenticatorConfig && !current.authenticationConfig) {
      const config = update.authenticatorConfig.find(c => c.alias === step.authenticatorConfig);
      kcadm(['create', `authentication/executions/${current.id}/config`, '-f', '-'], JSON.stringify(config));
    }
  }
}

// 4. Fluxos escolhidos no realm.
kcadm(['update', `realms/${realmName}`, '-f', '-'], JSON.stringify({ browserFlow, resetCredentialsFlow }));

// 5. Console de conta fechado (RN-AUT-38): o client desligado e os papéis padrão sem as permissões dele.
const [consoleClient] = json(['get', 'clients', '-q', 'clientId=account-console', '--fields', 'id']);
if (consoleClient?.id) kcadm(['update', `clients/${consoleClient.id}`, '-s', 'enabled=false']);
const composites = json(['get', 'roles/default-roles-devkit-produto/composites']).map(role => role.name);
const accountRoles = ['manage-account', 'manage-account-links'].filter(role => composites.includes(role));
if (accountRoles.length)
  kcadm(['remove-roles', '--rname', 'default-roles-devkit-produto', '--cclientid', 'account', ...accountRoles.flatMap(role => ['--rolename', role])]);

console.log('Keycloak local atualizado: tema devkit-produto, pt-BR, prazos, bloqueio, política de senha, troca de senha registrada, '
  + 'fluxos devkit-produto-browser (sem código no local) e devkit-produto-reset-credentials, console de conta fechado.');
