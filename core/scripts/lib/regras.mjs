// Leitura das regras de negócio (docs/regras) e das ligações entre elas. O formato está em
// .claude/skills/devkit-regras/modelo.md. Só lê.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CAMINHOS, campo, impressao, secao, semComentarios, tabela } from './projeto.mjs';

export const STATUS = ['Rascunho', 'Validada', 'Descontinuada'];
export const LIGACOES = { 'Depende de': 'depende', 'Exceção de': 'excecao', Substitui: 'substitui', 'Mesmo assunto': 'assunto' };
export const TIPOS_EM_ABERTO = { CF: 'conflito', LC: 'lacuna', IM: 'impedimento' };
export const SITUACOES = ['Aberto', 'Adiado', 'Resolvido'];
const OBRIGATORIOS = ['Regra', 'Quem', 'Prioridade', 'Status', 'Origem'];
// Campo que muda sem mudar o que foi validado: fica fora da impressão digital da regra.
const FORA_DO_QUE_VALE = /^\*\*(Status|Prioridade|Origem|Mesmo assunto):\*\*/;

export const idsDe = (texto) => [...new Set((texto ?? '').match(/\bRN-[A-Z]+-\d+\b/g) ?? [])];
const ordem = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true });

// Bloco de código vira linha vazia, para um exemplo não virar regra.
function semCodigo(texto) {
  let dentro = false;
  return texto
    .split('\n')
    .map((l) => {
      const cerca = /^\s{0,3}(`{3,}|~{3,})/.test(l);
      if (cerca) dentro = !dentro;
      return cerca || dentro ? '' : l;
    })
    .join('\n');
}

export function lerDocumento(original, caminho) {
  const texto = semComentarios(original.replace(/\r\n/g, '\n'));
  const limpo = semCodigo(texto);
  const linhas = limpo.split('\n');
  const brutas = texto.split('\n');
  const prefixo = campo(limpo, 'Prefixo')?.match(/^[A-Z]{2,}$/)?.[0] ?? null;
  const problemas = [];
  const erro = (linha, mensagem) => problemas.push({ documento: caminho, linha, mensagem });
  if (!prefixo) erro(1, 'falta "**Prefixo:**" com letras maiúsculas (exemplo: PED)');

  const regras = [];
  linhas.forEach((l, i) => {
    if (!/^#{1,6}\s+\W*RN\b/.test(l)) return;
    const m = l.match(/^### (RN-([A-Z]+)-\d{2,}) · (.+)$/);
    if (!m) return erro(i + 1, `título fora do formato "### RN-${prefixo ?? 'PED'}-01 · <título>": ${l.trim()}`);
    const resto = linhas.slice(i + 1).findIndex((x) => /^#{1,3}\s/.test(x));
    const fim = resto === -1 ? linhas.length : i + 1 + resto;
    const corpo = brutas.slice(i + 1, fim);
    const areaDosCampos = linhas.slice(i + 1, fim).join('\n');
    const regra = {
      id: m[1],
      titulo: m[3].trim(),
      documento: caminho,
      linha: i + 1,
      regra: campo(areaDosCampos, 'Regra') ?? '',
      quem: campo(areaDosCampos, 'Quem') ?? '',
      mensagens: campo(areaDosCampos, 'Mensagens') ?? '',
      prioridade: campo(areaDosCampos, 'Prioridade') ?? '',
      status: campo(areaDosCampos, 'Status') ?? '',
      origem: campo(areaDosCampos, 'Origem') ?? '',
      ligacoes: Object.entries(LIGACOES).flatMap(([nome, tipo]) => idsDe(campo(areaDosCampos, nome)).map((para) => ({ tipo, para }))),
      texto: [brutas[i], ...corpo].join('\n').trimEnd(),
    };
    regra.citadas = idsDe(regra.regra).filter((id) => id !== regra.id && !regra.ligacoes.some((v) => v.para === id));
    regra.impressao = impressao(regra.texto.split('\n').filter((x) => !FORA_DO_QUE_VALE.test(x)).map((x) => x.trim()).filter(Boolean).join('\n'));
    if (m[2] !== prefixo) erro(i + 1, `${regra.id} não usa o prefixo do documento (${prefixo})`);
    for (const nome of OBRIGATORIOS) if (!campo(areaDosCampos, nome)) erro(i + 1, `${regra.id} sem "**${nome}:**"`);
    if (regra.status && !STATUS.includes(regra.status)) erro(i + 1, `${regra.id} com status "${regra.status}": use ${STATUS.join(', ')}`);
    if (regra.prioridade && !/^P[123]$/.test(regra.prioridade)) erro(i + 1, `${regra.id} com prioridade "${regra.prioridade}": use P1, P2 ou P3`);
    if (regra.status !== 'Descontinuada' && !/^\s*(Dado|Dada|Dados|Dadas)\b[\s\S]*^\s*Quando\b[\s\S]*^\s*Então\b/m.test(corpo.join('\n'))) erro(i + 1, `${regra.id} sem cenário Dado, Quando, Então`);
    regras.push(regra);
  });

  const abertos = [];
  for (const celulas of tabela(secao(limpo, 'Em aberto')).linhas) {
    const [id = '', daRegra = '', oQue = '', recomendacao = '', situacao = ''] = celulas;
    const m = id.match(/^(CF|LC|IM)-([A-Z]+)-\d{2,}$/);
    if (!m || m[2] !== prefixo) {
      erro(null, `linha de "Em aberto" com ID "${id}": use CF, LC ou IM com o prefixo ${prefixo} (exemplo: CF-${prefixo}-01)`);
      continue;
    }
    const estado = SITUACOES.find((s) => situacao.startsWith(s)) ?? null;
    if (!estado) erro(null, `${id} com situação "${situacao}": comece por ${SITUACOES.join(', ')}`);
    if (estado && estado !== 'Aberto' && situacao.length < estado.length + 8) erro(null, `${id} está ${estado} sem dizer quem decidiu, quando e o quê`);
    if (!idsDe(daRegra).length) erro(null, `${id} sem a regra que ele atinge`);
    abertos.push({ id, tipo: TIPOS_EM_ABERTO[m[1]], regras: idsDe(daRegra), oQue, recomendacao, situacao, estado, documento: caminho });
  }
  const termos = tabela(secao(limpo, 'Termos')).linhas.map((c) => c[0].replace(/[*_`]/g, '').trim()).filter((t) => t.length > 2);
  return { caminho, titulo: limpo.match(/^# (.+)$/m)?.[1].trim() ?? caminho, prefixo, quemValida: campo(limpo, 'Quem valida') ?? '', termos, regras, abertos, problemas };
}

function markdownDe(pasta, prefixo = '') {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .sort()
    .flatMap((nome) => {
      const completo = join(pasta, nome);
      if (statSync(completo).isDirectory()) return markdownDe(completo, `${prefixo}${nome}/`);
      return nome.endsWith('.md') && nome !== 'README.md' ? [`${prefixo}${nome}`] : [];
    });
}

export function lerRegras(raiz) {
  const base = join(raiz, CAMINHOS.regras);
  const documentos = markdownDe(base).map((c) => lerDocumento(readFileSync(join(base, c), 'utf8'), c));
  const regras = new Map();
  const problemas = documentos.flatMap((d) => d.problemas);
  const prefixos = new Map();
  for (const d of documentos) {
    if (d.prefixo && prefixos.has(d.prefixo)) problemas.push({ documento: d.caminho, linha: 1, mensagem: `o prefixo ${d.prefixo} já é de ${prefixos.get(d.prefixo)}` });
    prefixos.set(d.prefixo, d.caminho);
    for (const r of d.regras) {
      if (regras.has(r.id)) problemas.push({ documento: d.caminho, linha: r.linha, mensagem: `${r.id} repetida (também em ${regras.get(r.id).documento})` });
      else regras.set(r.id, r);
    }
  }
  return { documentos, regras, abertos: documentos.flatMap((d) => d.abertos), problemas };
}

// O que ainda impede uma regra: "validar" (item aberto) ou "planejar" (também o impedimento adiado).
export const travasDaRegra = (base, id, para) =>
  base.abertos.filter((a) => a.regras.includes(id) && (a.estado === 'Aberto' || a.estado === null || (para === 'planejar' && a.tipo === 'impedimento' && a.estado === 'Adiado')));

export const arestas = (base) =>
  [...base.regras.values()].flatMap((r) => [...r.ligacoes.map((l) => ({ de: r.id, para: l.para, tipo: l.tipo })), ...r.citadas.map((para) => ({ de: r.id, para, tipo: 'cita' }))]);

// A vizinhança de um conjunto de regras: as ligadas (até dois saltos), as do mesmo documento e as que usam os mesmos
// termos. É o que o cérebro lê, em vez das regras todas.
export function vizinhas(base, ids, saltos = 2) {
  const partida = new Set(ids);
  const achadas = new Map();
  const anotar = (id, motivo, distancia) => {
    if (partida.has(id) || !base.regras.has(id)) return;
    const v = achadas.get(id) ?? { id, distancia, motivos: [] };
    v.distancia = Math.min(v.distancia, distancia);
    if (!v.motivos.includes(motivo)) v.motivos.push(motivo);
    achadas.set(id, v);
  };
  const todas = arestas(base);
  let fronteira = [...partida];
  for (let salto = 1; salto <= saltos; salto++) {
    const proxima = new Set();
    for (const a of todas)
      for (const [aqui, la] of [[a.de, a.para], [a.para, a.de]])
        if (fronteira.includes(aqui) && !partida.has(la)) {
          if (!achadas.has(la)) proxima.add(la);
          anotar(la, `${a.tipo} (${aqui})`, salto);
        }
    fronteira = [...proxima];
  }
  const documentos = base.documentos.filter((d) => d.regras.some((r) => partida.has(r.id)));
  for (const d of documentos) for (const r of d.regras) anotar(r.id, 'mesmo documento', 3);
  for (const termo of new Set(documentos.flatMap((d) => d.termos))) {
    const padrao = new RegExp(`(^|[^\\p{L}])${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'iu');
    const usam = [...base.regras.values()].filter((r) => padrao.test(`${r.titulo} ${r.regra}`));
    // Termo que aparece em regra demais não indica vizinhança.
    if (usam.length <= 25) for (const r of usam) anotar(r.id, `termo "${termo}"`, 4);
  }
  return [...achadas.values()].sort((a, b) => a.distancia - b.distancia || ordem(a.id, b.id));
}

export { ordem };
