// PreToolUse de Edit, Write e NotebookEdit: o código espera o plano e as tarefas aprovados, e ninguém além da pessoa
// mexe no livro de aprovações e nas travas.
import { relative, resolve, sep } from 'node:path';
import { barrar, lerEntrada, raizDe } from './entrada.mjs';
import { ehCodigo } from '../scripts/lib/entrega.mjs';
import { CAMINHOS, lerConfig } from '../scripts/lib/projeto.mjs';
import { podeCodar } from '../scripts/lib/travas.mjs';

const SO_DA_PESSOA = [CAMINHOS.livro, CAMINHOS.pendente, '.devkit/hooks/', '.devkit/git-hooks/', '.devkit/scripts/'];

const entrada = await lerEntrada();
const arquivo = entrada?.tool_input?.file_path ?? entrada?.tool_input?.notebook_path;
const raiz = arquivo ? raizDe(entrada, arquivo) : null;
if (raiz) {
  const caminho = relative(raiz, resolve(entrada.cwd ?? raiz, arquivo)).split(sep).join('/');
  try {
    if (caminho === CAMINHOS.livro || caminho === CAMINHOS.pendente) barrar('a aprovação é da pessoa. Peça com aprovacao.mjs pedir, e ela digita "aprovado".');
    else if (SO_DA_PESSOA.some((p) => p.endsWith('/') && caminho.startsWith(p))) barrar(`${caminho} é do devkit e não se edita no projeto. A mudança é feita no repositório do devkit.`);
    else if (!caminho.startsWith('..')) {
      const config = lerConfig(raiz);
      if (ehCodigo(config, caminho)) {
        const pode = podeCodar(raiz, config);
        if (!pode.ok) barrar(pode.motivo);
      }
    }
  } catch (erro) {
    barrar(`não consegui conferir se o código pode mudar (${erro.message}). Resolva isso antes de editar ${caminho}.`);
  }
}
