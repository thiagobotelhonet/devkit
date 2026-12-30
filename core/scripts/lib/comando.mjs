// Lê um comando do Bash o bastante para saber quais programas ele chama. Texto entre aspas e corpo de heredoc são
// argumento, não comando: uma mensagem de commit que cita "gh pr create" não abre PR nenhuma.
export function comandosDe(texto) {
  const comandos = [];
  let atual = [];
  let palavra = null;
  let delimitadores = [];
  const fecharPalavra = () => {
    if (palavra !== null) atual.push(palavra);
    palavra = null;
  };
  const fechar = () => {
    fecharPalavra();
    if (atual.length) comandos.push(atual);
    atual = [];
  };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === '\\') {
      if (texto[++i] !== '\n') palavra = (palavra ?? '') + (texto[i] ?? '');
    } else if (c === "'" || c === '"') {
      let fim = i + 1;
      let dentro = '';
      while (fim < texto.length && texto[fim] !== c) {
        if (c === '"' && texto[fim] === '\\') fim++;
        dentro += texto[fim++] ?? '';
      }
      // $( ) dentro de aspas duplas roda de verdade.
      if (c === '"') for (const m of dentro.matchAll(/\$\(([^()]*)\)/g)) comandos.push(...comandosDe(m[1]));
      palavra = (palavra ?? '') + dentro;
      i = fim;
    } else if (c === '<' && texto[i + 1] === '<' && texto[i + 2] !== '<') {
      const m = texto.slice(i).match(/^<<-?\s*(['"]?)([\w.-]+)\1/);
      if (m) {
        delimitadores.push(m[2]);
        i += m[0].length - 1;
      }
    } else if (c === '\n') {
      fechar();
      for (const d of delimitadores) {
        const resto = texto.slice(i + 1);
        const m = resto.match(new RegExp(`^[\\t ]*${d.replace(/[.]/g, '\\.')}[\\t ]*$`, 'm'));
        i += m ? m.index + m[0].length + 1 : resto.length;
      }
      delimitadores = [];
    } else if (';&|(){}`'.includes(c)) {
      // "2>&1" e "&>" são redirecionamento, não outro comando.
      if (c === '&' && (texto[i - 1] === '>' || texto[i + 1] === '>')) {
        palavra = (palavra ?? '') + c;
        continue;
      }
      if (c === '{' || c === '}') {
        if (palavra !== null || !/\s|^$/.test(texto[i + 1] ?? '')) {
          palavra = (palavra ?? '') + c;
          continue;
        }
      }
      if (c === '(' && palavra === '$') palavra = null;
      fechar();
    } else if (/\s/.test(c)) fecharPalavra();
    else palavra = (palavra ?? '') + c;
  }
  fechar();
  return comandos.map(semPrefixo).filter((c) => c.length);
}

// Tira o que vem antes do programa: variáveis (A=b), env, sudo, time, nohup, timeout 30.
function semPrefixo(palavras) {
  let i = 0;
  const variaveis = [];
  for (; i < palavras.length; i++) {
    if (/^[A-Za-z_]\w*=/.test(palavras[i])) variaveis.push(palavras[i]);
    else if (/^(env|sudo|time|nohup|command|exec|then|do|else|!)$/.test(palavras[i])) continue;
    else if (palavras[i] === 'timeout') i++;
    else break;
  }
  const resto = palavras.slice(i);
  resto.variaveis = variaveis;
  return resto;
}

export const programa = (palavras) => (palavras[0] ?? '').split('/').at(-1);
