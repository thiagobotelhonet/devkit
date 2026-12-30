// Senha, chave ou token esquecido no que está sendo gravado (A02 e A04 de docs/padroes/seguranca.md). Olha só as linhas que
// entram, e o aviso nunca repete o valor. Segura o engano comum: não troca o cuidado, nem acha segredo com cara de texto.
import { git } from './projeto.mjs';
import { EH_TESTE } from './entrega.mjs';

export const MARCA = 'sem segredo:';

const ARQUIVOS = [
  [/(^|\/)\.env(\.production|(\.[^/.]+)?\.local)?$/, 'arquivo .env, que guarda senha'],
  [/\.(pem|pfx|p12|jks|keystore)$|(^|\/)id_(rsa|ed25519|ecdsa)$/, 'arquivo de chave ou certificado'],
];

// Formatos que só existem para guardar segredo: valem em qualquer arquivo, teste incluído.
const FORMATOS = [
  [/-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/, 'chave privada'],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, 'chave da AWS'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/, 'token do GitHub'],
  [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/, 'chave de serviço de IA'],
  [/\b[rs]k_live_[A-Za-z0-9]{20,}/, 'chave de pagamento'],
  [/\bxox[abeoprs]-[A-Za-z0-9-]{20,}/, 'token do Slack'],
  [/\bAIza[A-Za-z0-9_-]{35}/, 'chave do Google'],
  [/\bwhsec_[A-Za-z0-9+/]{32,}={0,2}/, 'segredo de webhook'],
];

const NOME = '(?:senha|password|passwd|pwd|secret|segredo|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret)';
// nome = "valor", nome: "valor", "nome": "valor" e NOME=valor. O valor fica no grupo 1.
const ATRIBUICOES = [
  new RegExp(`${NOME}["'\`]?\\s*(?::|=>?)\\s*["'\`]([^"'\`]+)["'\`]`, 'gi'),
  new RegExp(`${NOME}\\s*[:=]\\s*([^\\s"'\`;,<>(){}]+)\\s*(?:;|$)`, 'gi'),
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@"']+:([^\s/@"']+)@/gi,
];

const REFERENCIA = /[${}<>*]|^(?:process\.|env\.|import\.|self\.|this\.)/;

// Sem espaço e misturando letra, número e bastante variedade. Nome de variável, frase e exemplo não passam por aqui.
function pareceSegredo(valor) {
  if (valor.length < 8 || /\s/.test(valor) || REFERENCIA.test(valor)) return false;
  if (!/[0-9]/.test(valor) || !/[A-Za-z]/.test(valor)) return false;
  const vezes = {};
  for (const c of valor) vezes[c] = (vezes[c] ?? 0) + 1;
  const variedade = -Object.values(vezes).reduce((soma, n) => soma + (n / valor.length) * Math.log2(n / valor.length), 0);
  return variedade >= 2.75;
}

/** O que há de suspeito numa linha, sem o valor; `null` quando não há nada. */
export function segredoNaLinha(caminho, linha) {
  if (linha.includes(MARCA)) return null;
  const formato = FORMATOS.find(([padrao]) => padrao.test(linha));
  if (formato) return formato[1];
  if (EH_TESTE.test(caminho)) return null;
  const achou = ATRIBUICOES.some((padrao) => [...linha.matchAll(padrao)].some((m) => pareceSegredo(m[1])));
  return achou ? 'senha, chave ou token' : null;
}

export const segredoNoNome = (caminho) => ARQUIVOS.find(([padrao]) => padrao.test(caminho))?.[1] ?? null;

/** As linhas que o commit acrescenta: { caminho, linha, texto }. O tamanho do trecho vem do @@, então o conteúdo não engana. */
function linhasNovas(diff) {
  const novas = [];
  let caminho = null;
  let linha = 0;
  let faltam = 0;
  let saem = 0;
  for (const l of diff.split('\n')) {
    if (faltam > 0 && l.startsWith('+')) {
      novas.push({ caminho, linha, texto: l.slice(1) });
      linha += 1;
      faltam -= 1;
    } else if (saem > 0 && l.startsWith('-')) saem -= 1;
    else if (l.startsWith('+++ ')) caminho = l.slice(4).replace(/^b\//, '').replace(/\t$/, '');
    else {
      const m = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
      if (m) [saem, linha, faltam] = [Number(m[1] ?? 1), Number(m[2]), Number(m[3] ?? 1)];
    }
  }
  return novas;
}

export function segredosNoCommit(raiz, nomes) {
  const args = ['-c', 'core.quotepath=false', 'diff', '--cached', '--unified=0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', '--diff-filter=ACMRT'];
  const existem = new Set((git(raiz, [...args, '--name-only']) ?? '').split('\n').filter(Boolean));
  const achados = nomes.filter((n) => existem.has(n) && segredoNoNome(n)).map((n) => `${n}: ${segredoNoNome(n)}`);
  for (const { caminho, linha, texto } of linhasNovas(git(raiz, args) ?? '')) {
    const oque = segredoNaLinha(caminho, texto);
    if (oque) achados.push(`${caminho}:${linha}: parece ${oque}`);
  }
  return achados;
}
