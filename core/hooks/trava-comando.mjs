// PreToolUse do Bash e da criação de PR por MCP: a PR espera o ok da pessoa, o merge é dela, e as travas não se pulam.
import { barrar, lerEntrada, raizDe } from './entrada.mjs';
import { comandosDe, programa } from '../scripts/lib/comando.mjs';
import { podeAbrirPr } from '../scripts/lib/travas.mjs';

const SO_LEEM = new Set(['cat', 'head', 'tail', 'grep', 'rg', 'wc', 'less', 'jq', 'ls', 'diff', 'echo', 'printf']);
const GIT_COM_LIVRO = new Set(['add', 'commit', 'diff', 'log', 'show', 'status', 'blame']);
const DO_LIVRO = /aprovacoes\.jsonl|saida\/pendente\.json|hooks\/aprovado/;

// O gh api manda GET, a não ser que diga outro método ou leve campos.
function escreveNaApi(args) {
  const metodo = args.join(' ').match(/(?:^| )(?:-X|--method)[ =]?(\w+)/)?.[1];
  return metodo ? metodo.toUpperCase() !== 'GET' : args.some((a) => /^(-f|-F|--field|--raw-field|--input)/.test(a));
}

export function motivoDaBarreira(texto, podePr) {
  for (const palavras of comandosDe(texto)) {
    const nome = programa(palavras);
    const [, ...args] = palavras;
    const semOpcoes = args.filter((a) => !a.startsWith('-'));
    if (nome === 'gh') {
      // gh -R dono/repo pr create: o valor do -R não é subcomando.
      const i = args.findIndex((a, k) => (a === 'pr' || a === 'api') && !/^(-R|--repo)$/.test(args[k - 1] ?? ''));
      const acao = args[i + 1];
      if (args[i] === 'pr' && acao === 'create' && !args.includes('--dry-run')) {
        const pode = podePr();
        if (!pode.ok) return pode.motivo;
      }
      if (args[i] === 'pr' && acao === 'merge') return 'o merge é da pessoa. Diga que a PR está pronta e passe o link.';
      if (args[i] === 'api' && args.some((a) => /(^|\/)pulls(\/\d+\/merge)?$/.test(a)) && escreveNaApi(args)) {
        const pode = podePr();
        if (!pode.ok) return pode.motivo;
      }
    }
    if (nome === 'git') {
      const sub = args.find((a, k) => !a.startsWith('-') && !/^-[cC]$/.test(args[k - 1] ?? ''));
      if ((sub === 'commit' || sub === 'push' || sub === 'merge') && args.includes('--no-verify')) return 'a conferência do commit não se pula. Corrija o que ela apontou ou mostre à pessoa.';
      if (sub === 'commit' && args.some((a) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a) && !/^-[a-zA-Z]*[mFCc]./.test(a))) return 'a conferência do commit não se pula (-n é --no-verify).';
      // Ler onde os hooks estão pode: git config core.hooksPath, sem valor depois.
      const soLe = sub === 'config' && (args.includes('--get') || (/^core\.hookspath$/i.test(args.at(-1)) && !args.some((a) => /^--(unset|add|replace|edit|remove)/.test(a)) && !args.includes('unset')));
      if (/core\.hookspath/i.test(args.join(' ')) && !soLe) return 'os hooks do git do devkit não se desligam.';
    }
    if ([...palavras.variaveis, ...args].some((a) => /^GIT_CONFIG_|core\.hookspath/i.test(a)) && nome !== 'git') return 'os hooks do git do devkit não se desligam.';
    if (DO_LIVRO.test([...palavras.variaveis, ...palavras].join(' ')) && !SO_LEEM.has(nome) && !(nome === 'git' && GIT_COM_LIVRO.has(semOpcoes[0]))) return 'a aprovação é da pessoa: ela digita "aprovado", e o hook registra.';
  }
  // Redirecionamento para o livro ("cat x >> docs/aprovacoes.jsonl") passa por um programa que só lê.
  if (/>{1,2}\s*["']?[^\s"'|;&]*(aprovacoes\.jsonl|saida\/pendente\.json)/.test(texto)) return 'a aprovação é da pessoa: ela digita "aprovado", e o hook registra.';
  return null;
}

if (import.meta.main) {
  const entrada = await lerEntrada();
  const raiz = entrada ? raizDe(entrada) : null;
  if (raiz) {
    const podePr = () => {
      try {
        return podeAbrirPr(raiz);
      } catch (erro) {
        return { ok: false, motivo: `não consegui conferir o ok da PR (${erro.message}).` };
      }
    };
    if (/^mcp__.*(create_pull_request|merge_pull_request)/.test(entrada.tool_name ?? '')) {
      const pode = /merge_pull_request/.test(entrada.tool_name) ? { ok: false, motivo: 'o merge é da pessoa.' } : podePr();
      if (!pode.ok) barrar(pode.motivo);
    } else if (typeof entrada.tool_input?.command === 'string') {
      const motivo = motivoDaBarreira(entrada.tool_input.command, podePr);
      if (motivo) barrar(motivo);
    }
  }
}
