// A página do cérebro: cada documento é um cartão, cada regra é um item, e as linhas são as ligações. Clicar numa regra
// acende as vizinhas e mostra o texto, o que está em aberto e o que nasceu dela. Um arquivo só, sem nada de fora.
import { LIGACOES } from './regras.mjs';

const NOMES = { ...Object.fromEntries(Object.entries(LIGACOES).map(([nome, tipo]) => [tipo, nome.toLowerCase()])), cita: 'cita' };
const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function montarPagina({ produto, base, ligacoes, nasceu, problemas }) {
  const dados = {
    documentos: base.documentos.map((d) => ({ titulo: d.titulo, caminho: d.caminho, regras: d.regras.map((r) => r.id) })),
    regras: Object.fromEntries([...base.regras.values()].map((r) => [r.id, { titulo: r.titulo, status: r.status, prioridade: r.prioridade, texto: r.texto, ...nasceu.get(r.id) }])),
    ligacoes,
    nomes: NOMES,
    abertos: base.abertos.filter((a) => a.estado !== 'Resolvido'),
    problemas,
  };
  // "<" escapado: um texto de regra com "</script>" não fecha o bloco.
  const json = JSON.stringify(dados).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mapa das regras${produto ? ` · ${escapar(produto)}` : ''}</title>
<style>
:root{--fundo:#f6f7f9;--cartao:#fff;--texto:#1b2430;--apoio:#5c6878;--linha:#d8dee6;--ok:#1a7f4b;--rascunho:#9a6200;--fora:#7a8594;--alerta:#b3261e;--foco:#1f5fd6}
@media(prefers-color-scheme:dark){:root{--fundo:#11151b;--cartao:#1a2029;--texto:#e7ebf1;--apoio:#9aa6b5;--linha:#2e3744;--ok:#5fcf95;--rascunho:#e5b04f;--fora:#7f8b9a;--alerta:#ff8a80;--foco:#7fabff}}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--fundo);color:var(--texto);font:15px/1.5 system-ui,sans-serif}
header{padding:20px 24px 8px}h1{font-size:22px;margin:0 0 4px}header p{margin:0;color:var(--apoio)}
.legenda{display:flex;gap:16px;flex-wrap:wrap;align-items:center;color:var(--apoio);font-size:13px}.legenda span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:var(--cor)}
.barra{display:flex;gap:8px 20px;flex-wrap:wrap;padding:12px 24px}
input{font:inherit;padding:8px 12px;border:1px solid var(--linha);border-radius:8px;background:var(--cartao);color:var(--texto);min-width:min(320px,100%)}
main{display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:20px;padding:0 24px 40px;align-items:start}
#mapa{position:relative;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:36px 56px;align-items:start}
#fios{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;z-index:1}
#fios path{fill:none;stroke:var(--apoio);stroke-width:1.2;opacity:.28}#fios path.aceso{stroke:var(--foco);stroke-width:2;opacity:1}#fios path.apagado{opacity:.06}
.documento{background:var(--cartao);border:1px solid var(--linha);border-radius:12px;padding:12px;position:relative}
.documento h2{font-size:14px;margin:0 0 8px}
.regra{display:block;width:100%;text-align:left;font:inherit;font-size:13px;color:inherit;background:none;border:1px solid var(--linha);border-left:4px solid var(--fora);border-radius:8px;padding:6px 8px;margin-top:6px;cursor:pointer}
.regra b{font-weight:600}.regra.Validada{border-left-color:var(--ok)}.regra.Rascunho{border-left-color:var(--rascunho)}.regra.aberta::after{content:"em aberto";color:var(--alerta);font-size:11px;font-weight:600;margin-left:6px}
.regra[aria-pressed=true]{outline:2px solid var(--foco)}.regra.apagada{opacity:.35}.regra:focus-visible{outline:2px solid var(--foco)}
aside{position:sticky;top:16px;max-height:calc(100vh - 32px);overflow:auto;background:var(--cartao);border:1px solid var(--linha);border-radius:12px;padding:16px}
aside h2{font-size:16px;margin:0 0 4px}aside h3{font-size:13px;margin:16px 0 4px;color:var(--apoio)}aside ul{margin:0;padding-left:18px}aside li{overflow-wrap:anywhere}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.5 ui-monospace,monospace;margin:8px 0 0}
.link{font:inherit;color:var(--foco);background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
@media(max-width:900px){main{grid-template-columns:minmax(0,1fr)}aside{position:static;max-height:none;order:-1}#fios{display:none}}
</style>
<header><h1>Mapa das regras</h1><p id="resumo"></p></header>
<div class="barra"><input id="busca" type="search" placeholder="Buscar por código ou texto" aria-label="Buscar regra"><div class="legenda"><span style="--cor:var(--ok)">Validada</span><span style="--cor:var(--rascunho)">Rascunho</span><span style="--cor:var(--fora)">Descontinuada</span></div></div>
<main><div id="mapa"><svg id="fios" aria-hidden="true"></svg></div><aside id="painel" aria-live="polite"></aside></main>
<script type="application/json" id="dados">${json}</script>
<script>
const D = JSON.parse(document.getElementById('dados').textContent);
const mapa = document.getElementById('mapa'), fios = document.getElementById('fios'), painel = document.getElementById('painel');
const botoes = new Map();
let escolhida = null;
const no = (tag, texto, classe) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (classe) e.className = classe; return e; };
const abertosDe = (id) => D.abertos.filter((a) => a.regras.includes(id));
const todas = Object.values(D.regras);
const conta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
document.getElementById('resumo').textContent = [conta(todas.length, 'regra', 'regras'), conta(todas.filter((r) => r.status === 'Validada').length, 'validada', 'validadas'), conta(D.ligacoes.length, 'ligação', 'ligações'), D.abertos.length + ' em aberto', conta(D.problemas.length, 'problema', 'problemas')].join(' · ');
for (const d of D.documentos) {
  const cartao = no('section', null, 'documento');
  cartao.append(no('h2', d.titulo));
  for (const id of d.regras) {
    const r = D.regras[id], b = no('button', null, 'regra ' + r.status + (abertosDe(id).length ? ' aberta' : ''));
    b.type = 'button';
    b.append(no('b', id + ' '), r.titulo);
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => escolher(escolhida === id ? null : id);
    botoes.set(id, b);
    cartao.append(b);
  }
  mapa.append(cartao);
}
function linhas() {
  fios.replaceChildren();
  const o = mapa.getBoundingClientRect();
  for (const l of D.ligacoes) {
    const de = botoes.get(l.de), para = botoes.get(l.para);
    if (!de?.offsetParent || !para?.offsetParent) continue;
    const a = de.getBoundingClientRect(), b = para.getBoundingClientRect();
    const mesma = Math.abs(a.left - b.left) < 5, dir = b.left >= a.left;
    const x1 = (dir && !mesma ? a.right : a.left) - o.left, x2 = (mesma || dir ? b.left : b.right) - o.left;
    const y1 = a.top + a.height / 2 - o.top, y2 = b.top + b.height / 2 - o.top, c = mesma ? -26 : dir ? 40 : -40;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M' + x1 + ' ' + y1 + 'C' + (x1 + c) + ' ' + y1 + ' ' + (mesma ? x2 + c : x2 - c) + ' ' + y2 + ' ' + x2 + ' ' + y2);
    if (escolhida) p.setAttribute('class', l.de === escolhida || l.para === escolhida ? 'aceso' : 'apagado');
    fios.append(p);
  }
}
function lista(titulo, itens) {
  if (!itens.length) return;
  painel.append(no('h3', titulo));
  const ul = no('ul');
  for (const i of itens) { const li = no('li'); li.append(...[].concat(i)); ul.append(li); }
  painel.append(ul);
}
const irPara = (id) => { const b = no('button', id, 'link'); b.type = 'button'; b.onclick = () => escolher(id); return b; };
function escolher(id) {
  escolhida = id;
  const perto = new Set(id ? [id, ...D.ligacoes.filter((l) => l.de === id || l.para === id).flatMap((l) => [l.de, l.para])] : []);
  for (const [k, b] of botoes) { b.setAttribute('aria-pressed', String(k === id)); b.classList.toggle('apagada', Boolean(id) && !perto.has(k)); }
  painel.replaceChildren();
  if (!id) {
    painel.append(no('h2', 'Clique numa regra'), no('p', 'As ligadas a ela acendem, e aqui aparecem o texto e o que nasceu dela.'));
    lista('Em aberto', D.abertos.map((a) => [a.id + ' (' + a.tipo + (a.estado === 'Adiado' ? ', adiado' : '') + ') ', ...a.regras.flatMap((r) => [irPara(r), ' ']), a.oQue]));
    lista('Problemas', D.problemas.map((p) => p.documento + (p.linha ? ':' + p.linha : '') + ': ' + p.mensagem));
  } else {
    const r = D.regras[id];
    painel.append(no('h2', id + ' · ' + r.titulo), no('p', [r.status, r.prioridade].filter(Boolean).join(' · ')));
    lista('Em aberto', abertosDe(id).map((a) => a.id + ' (' + a.tipo + '): ' + a.oQue));
    lista('Esta regra', D.ligacoes.filter((l) => l.de === id).map((l) => [D.nomes[l.tipo] + ' ', irPara(l.para), ' ' + D.regras[l.para].titulo]));
    lista('Quem aponta para ela', D.ligacoes.filter((l) => l.para === id).map((l) => [irPara(l.de), ' ' + D.regras[l.de].titulo + ' (' + D.nomes[l.tipo] + ')']));
    lista('Planos', r.planos.map((p) => p.entrega + (p.titulo ? ': ' + p.titulo : '')));
    lista('Tarefas', r.tarefas.map((t) => (t.pronta ? '✓ ' : '○ ') + t.entrega + ' ' + t.tarefa + ': ' + t.titulo));
    lista('Testes', r.testes);
    painel.append(no('h3', 'Texto'), no('pre', r.texto));
    if (matchMedia('(max-width:900px)').matches) painel.scrollIntoView({ block: 'start' });
  }
  linhas();
}
document.getElementById('busca').oninput = (e) => {
  const limpar = (t) => t.normalize('NFD').replace(/\\p{M}/gu, '').toLowerCase(), q = limpar(e.target.value.trim());
  for (const [id, b] of botoes) b.hidden = Boolean(q) && !limpar(id + ' ' + D.regras[id].texto).includes(q);
  for (const c of mapa.querySelectorAll('.documento')) c.hidden = ![...c.querySelectorAll('.regra')].some((b) => !b.hidden);
  linhas();
};
addEventListener('resize', linhas);
// mapa.html#RN-PED-01 abre já na regra.
const doEndereco = () => { const id = decodeURIComponent(location.hash.slice(1)); escolher(botoes.has(id) ? id : null); };
addEventListener('hashchange', doEndereco);
doEndereco();
</script>
</html>
`;
}
