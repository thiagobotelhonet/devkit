// O cérebro: confere as regras e as ligações, e responde quem é vizinho de quem.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { aprovada, lerLivro } from './lib/aprovacoes.mjs';
import { lerPlano, lerTarefas, pastasDeEntrega, testesPorRegra } from './lib/entrega.mjs';
import { montarPagina } from './lib/pagina.mjs';
import { CAMINHOS, Falta, lerConfig, rodar } from './lib/projeto.mjs';
import { arestas, idsDe, lerRegras, ordem, travasDaRegra, vizinhas } from './lib/regras.mjs';

const USO = `Uso: node .devkit/scripts/mapa.mjs <comando>
  checar                     confere todas as regras, as ligações e os itens em aberto
  proximo <PREFIXO> [TIPO]   o próximo código livre (TIPO: RN, CF de conflito, LC de lacuna, IM de impedimento)
  vizinhas <RN...>           as regras que uma mudança pode atingir, com o texto das ligadas diretamente
  afetados <RN...>           os planos, as tarefas e os testes que citam as regras
  pagina                     gera a página com o mapa (${CAMINHOS.mapa})
  json                       as regras, as ligações e os itens em aberto, para outro programa ler`;

export function checar(raiz) {
  const base = lerRegras(raiz);
  const livro = lerLivro(raiz);
  const problemas = [...base.problemas];
  const erro = (r, mensagem) => problemas.push({ documento: r.documento, linha: r.linha ?? null, mensagem });
  for (const r of base.regras.values()) {
    for (const { tipo, para } of r.ligacoes) {
      const alvo = base.regras.get(para);
      if (!alvo) erro(r, `${r.id} cita ${para}, que não existe`);
      else if (para === r.id) erro(r, `${r.id} se liga a ela mesma`);
      else if (r.status === 'Validada' && tipo === 'depende' && alvo.status !== 'Validada') erro(r, `${r.id} está Validada e depende de ${para}, que está ${alvo.status}`);
      else if (r.status === 'Validada' && tipo === 'substitui' && alvo.status !== 'Descontinuada') erro(r, `${r.id} substitui ${para}, que ainda está ${alvo.status}`);
      else if (r.status !== 'Descontinuada' && tipo !== 'substitui' && alvo.status === 'Descontinuada') erro(r, `${r.id} se liga a ${para}, que está Descontinuada`);
    }
    for (const id of r.citadas) if (!base.regras.has(id)) erro(r, `${r.id} cita ${id}, que não existe`);
    if (r.status !== 'Validada') continue;
    for (const t of travasDaRegra(base, r.id, 'validar')) erro(r, `${r.id} está Validada com ${t.tipo} aberto (${t.id})`);
    if (!aprovada(livro, 'regra', r.id, r.impressao)) erro(r, `${r.id} está Validada sem o ok da pessoa para este texto: volte para Rascunho e peça a validação`);
  }
  for (const a of base.abertos) for (const id of a.regras) if (!base.regras.has(id)) problemas.push({ documento: a.documento, linha: null, mensagem: `${a.id} cita ${id}, que não existe` });
  for (const volta of voltas(base)) problemas.push({ documento: base.regras.get(volta[0]).documento, linha: null, mensagem: `dependência em círculo: ${volta.join(' → ')}` });
  const conta = (s) => [...base.regras.values()].filter((r) => r.status === s).length;
  return {
    reprovado: problemas.length > 0,
    documentos: base.documentos.length,
    regras: { total: base.regras.size, validadas: conta('Validada'), rascunho: conta('Rascunho'), descontinuadas: conta('Descontinuada') },
    emAberto: base.abertos.filter((a) => a.estado === 'Aberto').map((a) => ({ id: a.id, tipo: a.tipo, regras: a.regras })),
    problemas,
  };
}

function voltas(base) {
  const achadas = [];
  const estado = new Map();
  const visitar = (id, caminho) => {
    if (estado.get(id) === 'pronta') return;
    if (estado.get(id) === 'aberta') return void achadas.push([...caminho.slice(caminho.indexOf(id)), id]);
    estado.set(id, 'aberta');
    for (const l of base.regras.get(id)?.ligacoes ?? []) if (l.tipo === 'depende' && base.regras.has(l.para)) visitar(l.para, [...caminho, id]);
    estado.set(id, 'pronta');
  };
  for (const id of base.regras.keys()) visitar(id, []);
  return achadas;
}

function exigir(base, args) {
  const ids = idsDe(args.join(' '));
  if (!ids.length) throw new Falta('Diga os códigos das regras (exemplo: RN-PED-07).');
  const faltando = ids.filter((id) => !base.regras.has(id));
  if (faltando.length) throw new Falta(`Não existe em ${CAMINHOS.regras}: ${faltando.join(', ')}.`);
  return ids;
}

const ordemDoPlano = (a, b) => ordem(a.entrega, b.entrega);

// Tudo que nasceu de cada regra: planos, tarefas e testes.
export function nasceuDe(raiz, ids) {
  const testes = testesPorRegra(raiz, lerConfig(raiz), ids);
  const saida = new Map(ids.map((id) => [id, { planos: [], tarefas: [], testes: [...testes.get(id).api, ...testes.get(id).tela] }]));
  for (const entrega of pastasDeEntrega(raiz)) {
    const pasta = `${CAMINHOS.entregas}/${entrega}`;
    const plano = lerPlano(raiz, pasta);
    const tarefas = lerTarefas(raiz, pasta);
    for (const id of ids) {
      if (plano?.regras.some((r) => r.id === id)) saida.get(id).planos.push({ entrega, titulo: plano.titulo });
      for (const t of [...(tarefas?.tarefas ?? []), ...(tarefas?.correcoes ?? [])]) if (t.regras.includes(id)) saida.get(id).tarefas.push({ entrega, tarefa: t.id, pronta: t.pronta, titulo: t.titulo });
    }
  }
  for (const v of saida.values()) v.planos.sort(ordemDoPlano);
  return saida;
}

const paraFora = ({ texto, citadas, ...r }) => r;

await rodar(
  {
    checar,
    proximo(raiz, [prefixo, tipo = 'RN']) {
      if (!/^[A-Z]{2,}$/.test(prefixo ?? '') || !/^(RN|CF|LC|IM)$/.test(tipo)) throw new Falta('Uso: proximo <PREFIXO> [RN|CF|LC|IM]');
      const base = lerRegras(raiz);
      const usados = [...base.regras.keys(), ...base.abertos.map((a) => a.id)].filter((id) => id.startsWith(`${tipo}-${prefixo}-`)).map((id) => Number(id.split('-')[2]));
      return { id: `${tipo}-${prefixo}-${String(Math.max(0, ...usados) + 1).padStart(2, '0')}` };
    },
    vizinhas(raiz, args) {
      const base = lerRegras(raiz);
      const ids = exigir(base, args);
      const achadas = vizinhas(base, ids).map((v) => {
        const r = base.regras.get(v.id);
        return { ...v, titulo: r.titulo, documento: r.documento, status: r.status, regra: r.regra, ...(v.distancia === 1 ? { texto: r.texto } : {}) };
      });
      const todas = new Set([...ids, ...achadas.map((v) => v.id)]);
      return { partida: ids, vizinhas: achadas, emAberto: base.abertos.filter((a) => a.estado !== 'Resolvido' && a.regras.some((id) => todas.has(id))) };
    },
    afetados(raiz, args) {
      const ids = exigir(lerRegras(raiz), args);
      return Object.fromEntries(nasceuDe(raiz, ids));
    },
    pagina(raiz) {
      const base = lerRegras(raiz);
      const nasceu = nasceuDe(raiz, [...base.regras.keys()]);
      const caminho = join(raiz, CAMINHOS.mapa);
      mkdirSync(dirname(caminho), { recursive: true });
      const problemas = checar(raiz).problemas;
      writeFileSync(caminho, montarPagina({ produto: lerConfig(raiz).produto, base, ligacoes: arestas(base).filter((a) => base.regras.has(a.para)), nasceu, problemas }));
      return { pagina: CAMINHOS.mapa, regras: base.regras.size };
    },
    json(raiz) {
      const base = lerRegras(raiz);
      return { documentos: base.documentos.map(({ regras, abertos, problemas, ...d }) => d), regras: [...base.regras.values()].map(paraFora), ligacoes: arestas(base), emAberto: base.abertos };
    },
  },
  USO,
);
