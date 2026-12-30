// A entrega em andamento: a pasta em docs/entregas, o plano, as tarefas e o que mudou no código.
// A entrega sai do nome do branch: entrega/012-cancelar-pedido usa docs/entregas/012-cancelar-pedido. A correção pequena
// fica num branch ajuste/<nome>, sem plano nem tarefas, e tem limite de tamanho e de assunto.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CAMINHOS, campo, git, impressao, lerTexto, secao, semComentarios, tabela } from './projeto.mjs';
import { idsDe, travasDaRegra } from './regras.mjs';

export const SECOES_DO_PLANO = ['O que muda', 'Regras e testes', 'Dados', 'API', 'Telas e acesso', 'Decisões', 'Riscos', 'Como validar', 'Fora'];
const LINHAS_DO_PLANO = 90;

export const branchAtual = (raiz) => git(raiz, ['symbolic-ref', '--short', '-q', 'HEAD']);

export function entregaAtual(raiz) {
  const branch = branchAtual(raiz);
  const m = branch?.match(/^(entrega|ajuste)\/([a-z0-9][a-z0-9-]*)$/);
  if (!m) return { tipo: null, branch, nome: null, pasta: null };
  return { tipo: m[1], branch, nome: m[2], pasta: m[1] === 'entrega' ? `${CAMINHOS.entregas}/${m[2]}` : null };
}

// --- Plano ---------------------------------------------------------------------------------------------------------
export function lerPlano(raiz, pasta) {
  const original = lerTexto(raiz, `${pasta}/plano.md`);
  if (original === null) return null;
  const texto = semComentarios(original);
  const parte = secao(texto, 'Regras e testes') ?? '';
  const { cabecalho, linhas } = tabela(parte);
  const coluna = (nome) => cabecalho.findIndex((c) => c.toLowerCase() === nome);
  const regras = linhas.flatMap((c) => idsDe(c[0]).map((id) => ({ id, api: c[coluna('api')] ?? '', tela: c[coluna('tela')] ?? '' })));
  return {
    texto,
    titulo: texto.match(/^# Plano: (.+)$/m)?.[1].trim() ?? null,
    tipo: campo(texto, 'Tipo'),
    esboco: campo(texto, 'Esboço') ?? '',
    regras,
    semRegra: parte.match(/^Sem regra de negócio: (.{10,})$/m)?.[1] ?? null,
  };
}

const testar = (valor) => /^sim\b/i.test(valor);

export function conferirPlano(raiz, pasta, base) {
  const plano = lerPlano(raiz, pasta);
  if (!plano) return [`falta o ${pasta}/plano.md`];
  const problemas = [];
  if (!plano.titulo) problemas.push('falta o título "# Plano: <nome>"');
  if (!['normal', 'sensível'].includes(plano.tipo)) problemas.push('"**Tipo:**" é normal ou sensível');
  for (const nome of SECOES_DO_PLANO) {
    const corpo = secao(plano.texto, nome);
    if (corpo === null) problemas.push(`falta a seção "## ${nome}"`);
    else if (!corpo.trim()) problemas.push(`a seção "## ${nome}" está vazia: escreva o que muda ou "Não muda"`);
  }
  const linhas = plano.texto.split('\n').filter((l) => l.trim()).length;
  if (linhas > LINHAS_DO_PLANO) problemas.push(`o plano tem ${linhas} linhas; o limite é uma página (${LINHAS_DO_PLANO})`);
  for (const m of plano.texto.matchAll(/\[(DECIDIR|PREENCHER)[^\]]*\]/g)) problemas.push(`ficou por resolver: ${m[0]}`);

  if (plano.esboco === 'esboco.html') {
    if (!existsSync(join(raiz, pasta, 'esboco.html'))) problemas.push('o plano cita o esboco.html, e ele não existe: chame a /devkit-design');
  } else if (!/^não: .{10,}/.test(plano.esboco)) problemas.push('"**Esboço:**" é "esboco.html" ou "não: <motivo>"');

  if (!plano.regras.length && !plano.semRegra) problemas.push('nenhuma regra na tabela "Regras e testes" (entrega técnica escreve "Sem regra de negócio: <motivo>")');
  const vistas = new Set();
  for (const { id, api, tela } of plano.regras) {
    if (vistas.has(id)) problemas.push(`${id} aparece duas vezes na tabela`);
    vistas.add(id);
    const regra = base.regras.get(id);
    if (!regra) {
      problemas.push(`${id} não existe em ${CAMINHOS.regras}`);
      continue;
    }
    if (regra.status !== 'Validada') problemas.push(`${id} está ${regra.status}: só regra Validada entra no plano`);
    for (const t of travasDaRegra(base, id, 'planejar')) problemas.push(`${id} tem ${t.tipo} em aberto (${t.id})`);
    for (const [onde, valor] of [['API', api], ['Tela', tela]])
      if (!testar(valor) && !/^não: .{5,}/i.test(valor)) problemas.push(`${id}, coluna ${onde}: "sim" ou "não: <motivo>"`);
    if (!testar(api) && !testar(tela)) problemas.push(`${id} ficou sem nenhum teste`);
    if (regra.regra.length > 40 && plano.texto.replace(/\s+/g, ' ').includes(regra.regra.replace(/\s+/g, ' ').slice(0, 60))) problemas.push(`o plano copia o texto da ${id}: cite só o código dela`);
  }
  return problemas;
}

// O plano aprovado vale enquanto não mudar o texto dele, o esboço nem as regras que ele cita.
export function impressaoDoPlano(raiz, pasta, base) {
  const plano = lerPlano(raiz, pasta);
  if (!plano) return null;
  const esboco = plano.esboco === 'esboco.html' ? (lerTexto(raiz, `${pasta}/esboco.html`) ?? '') : '';
  const regras = plano.regras.map(({ id }) => `${id}:${base.regras.get(id)?.impressao ?? '-'}`).sort();
  return impressao([plano.texto.split('\n').map((l) => l.trim()).filter(Boolean).join('\n'), esboco, ...regras].join('\n'));
}

// --- Tarefas -------------------------------------------------------------------------------------------------------
// - [ ] T02 [P] RN-PED-07 Recusar depois de 24 horas + teste (depois de T01)
const TAREFA = /^- \[([ x])\] ([TC]\d{2,}) (?:(\[P\]) )?(?:(\[técnica\])|((?:RN-[A-Z]+-\d+)(?:, RN-[A-Z]+-\d+)*)) (.+)$/;

export function lerTarefas(raiz, pasta) {
  const original = lerTexto(raiz, `${pasta}/tarefas.md`);
  if (original === null) return null;
  const texto = semComentarios(original);
  const ler = (nome) => {
    const lidas = [];
    const invalidas = [];
    for (const l of (secao(texto, nome) ?? '').split('\n').map((x) => x.trimEnd())) {
      if (!/^\s*[-*] /.test(l)) continue;
      const m = l.match(TAREFA);
      if (!m) {
        if (!/^- Nenhuma\.?$/.test(l)) invalidas.push(l.trim());
        continue;
      }
      const depois = m[6].match(/\(depois de ([^)]+)\)\s*$/)?.[1] ?? '';
      const semDepois = m[6].replace(/\s*\(depois de [^)]+\)\s*$/, '');
      lidas.push({ id: m[2], pronta: m[1] === 'x', paralela: Boolean(m[3]), tecnica: Boolean(m[4]), regras: idsDe(m[5]), teste: /\+ teste$/.test(semDepois), titulo: semDepois.replace(/\s*\+ teste$/, ''), depois: depois.match(/[TC]\d+/g) ?? [], linha: l });
    }
    return { lidas, invalidas };
  };
  const principais = ler('Tarefas');
  const correcoes = ler('Correções');
  return { texto, issue: campo(texto, 'Issue'), tarefas: principais.lidas, correcoes: correcoes.lidas, invalidas: [...principais.invalidas, ...correcoes.invalidas], ondeParei: (secao(texto, 'Onde parei') ?? '').trim() };
}

export function conferirTarefas(raiz, pasta) {
  const lidas = lerTarefas(raiz, pasta);
  const plano = lerPlano(raiz, pasta);
  if (!lidas) return [`falta o ${pasta}/tarefas.md`];
  if (!plano) return [`falta o ${pasta}/plano.md`];
  const problemas = lidas.invalidas.map((l) => `tarefa fora do formato "- [ ] T01 RN-PED-01 <o que fazer> + teste": ${l}`);
  if (!lidas.tarefas.length) problemas.push('nenhuma tarefa');
  const doPlano = new Map(plano.regras.map((r) => [r.id, r]));
  const vistas = new Set();
  for (const t of [...lidas.tarefas, ...lidas.correcoes]) {
    if (vistas.has(t.id)) problemas.push(`${t.id} aparece duas vezes`);
    for (const d of t.depois) if (!vistas.has(d)) problemas.push(`${t.id} depende de ${d}, que não vem antes dela`);
    vistas.add(t.id);
    for (const id of t.regras) if (!doPlano.has(id)) problemas.push(`${t.id} cita ${id}, que não está no plano`);
    if (t.regras.length && !t.teste) problemas.push(`${t.id} mexe com regra e está sem "+ teste"`);
  }
  for (const id of doPlano.keys()) if (!lidas.tarefas.some((t) => t.regras.includes(id))) problemas.push(`${id} está no plano e não tem tarefa`);
  if (!lidas.ondeParei) problemas.push('falta a seção "## Onde parei"');
  return problemas;
}

// Marcar como pronta, anotar o "Onde parei" e acrescentar correção não derrubam o ok: o combinado não mudou.
export function impressaoDasTarefas(raiz, pasta, base) {
  const lidas = lerTarefas(raiz, pasta);
  if (!lidas) return null;
  return impressao([impressaoDoPlano(raiz, pasta, base), ...lidas.tarefas.map((t) => t.linha.replace(/^- \[[ x]\] /, ''))].join('\n'));
}

// --- O código que mudou --------------------------------------------------------------------------------------------
export function pontoDePartida(raiz, branchBase) {
  for (const ref of [`origin/${branchBase}`, branchBase]) {
    const sha = git(raiz, ['merge-base', ref, 'HEAD']);
    if (sha) return sha;
  }
  return null;
}

export function mudancas(raiz, desde) {
  const arquivos = [];
  let atual = null;
  let cabecalho = true;
  const diff = git(raiz, ['-c', 'core.quotepath=false', 'diff', '--no-ext-diff', '--no-renames', '--unified=0', desde ?? 'HEAD']) ?? '';
  for (const linha of diff.split('\n')) {
    if (linha.startsWith('diff --git ')) {
      atual = { caminho: linha.slice(linha.lastIndexOf(' b/') + 3), estado: 'M', mais: [], menos: [] };
      cabecalho = true;
      arquivos.push(atual);
    } else if (!atual) continue;
    else if (linha.startsWith('@@')) cabecalho = false;
    else if (cabecalho) {
      if (linha.startsWith('new file')) atual.estado = 'A';
      else if (linha.startsWith('deleted file')) atual.estado = 'D';
    } else if (linha.startsWith('+')) atual.mais.push(linha.slice(1));
    else if (linha.startsWith('-')) atual.menos.push(linha.slice(1));
  }
  for (const caminho of (git(raiz, ['-c', 'core.quotepath=false', 'ls-files', '--others', '--exclude-standard']) ?? '').split('\n').filter(Boolean)) {
    const completo = join(raiz, caminho);
    const legivel = EH_CODIGO.test(caminho) && statSync(completo).size < 1024 * 1024;
    arquivos.push({ caminho, estado: 'A', mais: legivel ? readFileSync(completo, 'utf8').split('\n') : [], menos: [] });
  }
  return arquivos;
}

const EH_CODIGO = /\.(?:[cm]?[jt]sx?|cs|sql|css)$/;
export const EH_TESTE = /(^|\/)(tests?|__tests__|e2e)\/|\.(test|spec)\.[cm]?[jt]sx?$|Tests?\.cs$/;
const EH_GERADO = /\.gen\.[jt]sx?$|\.Designer\.cs$|(^|\/)(pnpm-lock\.yaml|package-lock\.json|packages\.lock\.json)$/;

const ASSUNTOS = Object.entries({
  'login e acesso': 'auth authentication authorization authorize login logout session password credential secret token oidc jwt keycloak permission policy access role',
  'separação entre clientes': 'tenant tenancy rls',
  'dado pessoal': 'audit privacy lgpd personal anonymize retention',
  dinheiro: 'payment billing invoice price pricing charge refund wallet checkout commission subscription',
  'migração do banco': 'migration',
});
const CAMINHOS_SENSIVEIS = [
  [/(^|\/)infra\/|(^|\/)(docker-)?compose[^/]*\.ya?ml$|(^|\/)Dockerfile|^\.github\/(workflows|actions)\//, 'infraestrutura'],
  [/(^|\/)(\.env[^/]*|appsettings[^/]*\.json)$/, 'configuração do sistema'],
  [/^\.devkit\/(hooks|git-hooks|scripts)\/|^\.claude\/settings/, 'trava do devkit'],
  [/\.sql$/, 'migração do banco'],
];
const TRECHOS_SENSIVEIS = [
  [/\bAllowAnonymous\b/, 'rota sem login'],
  [/dangerouslySetInnerHTML|\.innerHTML\s*=/, 'HTML sem escape'],
  [/IgnoreQueryFilters|row level security|bypassrls/i, 'filtro do cliente desligado'],
  [/(FromSql|ExecuteSql)Raw/, 'SQL escrito à mão'],
];
const PROTECAO = /\[Authorize|RequireAuthorization|RequirePermission|\bauthorize\w*\(/i;

export function motivoSensivel({ caminho, estado, mais, menos }) {
  if (/\.md$/i.test(caminho)) return null;
  const fixo = CAMINHOS_SENSIVEIS.find(([padrao]) => padrao.test(caminho));
  if (fixo) return fixo[1];
  const teste = EH_TESTE.test(caminho);
  if (teste && estado === 'A') return null;
  const palavras = caminho.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z0-9]+/);
  for (const [assunto, lista] of ASSUNTOS) {
    const alvo = lista.split(' ');
    if (palavras.some((p) => alvo.includes(p) || alvo.includes(p.replace(/ies$/, 'y')) || alvo.includes(p.replace(/s$/, '')))) return assunto;
  }
  if (teste || !EH_CODIGO.test(caminho)) return null;
  const trecho = TRECHOS_SENSIVEIS.find(([padrao]) => mais.some((l) => padrao.test(l)));
  if (trecho) return trecho[1];
  const novas = new Set(mais.map((l) => l.trim()));
  return menos.some((l) => PROTECAO.test(l) && !novas.has(l.trim())) ? 'proteção de acesso removida' : null;
}

export const ehCodigo = (config, caminho) => config.codigo.some((p) => caminho.startsWith(p));

// O tamanho real da entrega, medido pelo que mudou: pequena, normal ou sensível.
export function medir(raiz, config, arquivos = mudancas(raiz, pontoDePartida(raiz, config.branchBase))) {
  const sensiveis = arquivos.map((a) => ({ arquivo: a.caminho, motivo: motivoSensivel(a) })).filter((s) => s.motivo);
  const deCodigo = arquivos.filter((a) => ehCodigo(config, a.caminho) && EH_CODIGO.test(a.caminho) && !EH_TESTE.test(a.caminho) && !EH_GERADO.test(a.caminho));
  const linhas = deCodigo.reduce((soma, a) => soma + a.mais.length + a.menos.length, 0);
  const grande = [];
  if (deCodigo.length > config.pequena.arquivos) grande.push(`${deCodigo.length} arquivos de código (o limite é ${config.pequena.arquivos})`);
  if (linhas > config.pequena.linhas) grande.push(`${linhas} linhas de código (o limite é ${config.pequena.linhas})`);
  if (arquivos.some((a) => a.caminho.startsWith(`${CAMINHOS.regras}/`))) grande.push('mexe em regra de negócio');
  if (arquivos.some((a) => /(^|\/)(package\.json|Directory\.Packages\.props|[^/]+\.csproj)$/.test(a.caminho))) grande.push('mexe em dependência');
  const motivos = [...sensiveis.map((s) => `${s.motivo} (${s.arquivo})`), ...grande];
  return { tamanho: sensiveis.length ? 'sensível' : grande.length ? 'normal' : 'pequena', arquivos: deCodigo.length, linhas, motivos };
}

// Teste apagado, pulado ou isolado nesta entrega: o jeito mais fácil de "passar" escondendo um defeito.
export function testesEnfraquecidos(arquivos) {
  const achados = [];
  const CASO = /^\s*(\[(Fact|Theory)\b|(it|test)(\.each)?\s*\()/;
  const PULA = /\bSkip\s*=|\b(it|test|describe)\.(skip|only|todo|fixme)\b|\bx(it|describe)\s*\(/;
  for (const a of arquivos.filter((x) => EH_TESTE.test(x.caminho))) {
    if (a.estado === 'D') achados.push(`${a.caminho}: arquivo de teste apagado`);
    else {
      const saldo = a.menos.filter((l) => CASO.test(l)).length - a.mais.filter((l) => CASO.test(l)).length;
      if (saldo > 0) achados.push(`${a.caminho}: ${saldo} teste(s) a menos`);
    }
    for (const l of a.mais) if (PULA.test(l)) achados.push(`${a.caminho}: teste pulado ou isolado: ${l.trim().slice(0, 100)}`);
  }
  return achados;
}

// Os testes que citam cada regra. No C#, o nome do método não aceita hífen: RN_PED_07 também vale.
export function testesPorRegra(raiz, config, ids) {
  const arquivos = (git(raiz, ['-c', 'core.quotepath=false', 'ls-files', '--cached', '--others', '--exclude-standard', '--', ...config.testes.api, ...config.testes.tela]) ?? '').split('\n').filter(Boolean);
  const mapa = new Map(ids.map((id) => [id, { api: [], tela: [] }]));
  for (const caminho of new Set(arquivos)) {
    const daApi = config.testes.api.some((p) => caminho.startsWith(p)) && /\.cs$|\.feature$/.test(caminho);
    const daTela = config.testes.tela.some((p) => caminho.startsWith(p)) && /\.(test|spec)\.[cm]?[jt]sx?$/.test(caminho);
    if ((!daApi && !daTela) || !existsSync(join(raiz, caminho))) continue;
    const texto = readFileSync(join(raiz, caminho), 'utf8');
    for (const id of ids) if (new RegExp(`(?<![A-Za-z0-9])${id.replaceAll('-', '[-_]')}(?!\\d)`).test(texto)) mapa.get(id)[daApi ? 'api' : 'tela'].push(caminho);
  }
  return mapa;
}

export function pastasDeEntrega(raiz) {
  const base = join(raiz, CAMINHOS.entregas);
  return existsSync(base) ? readdirSync(base).filter((n) => /^\d{3}-/.test(n)).sort() : [];
}
