// Peças do gerador de cadastro (scripts/new-cadastro.mjs): os argumentos, as palavras que entram nos modelos e as edições
// que ligam o cadastro à API e ao painel. Funções puras, sem processo nem disco, para scripts/tests/cadastro.test.mjs.
import { GeneratorError, kebabCase, UsageError } from './api-templates.mjs';

export const CADASTRO_TEMPLATES = 'scripts/templates/cadastro';

export const CADASTRO_USAGE = `Uso: node scripts/new-cadastro.mjs <Nome> --singular <texto> --plural <texto> [opções]
Ex.: node scripts/new-cadastro.mjs Customer --singular cliente --plural clientes
     node scripts/new-cadastro.mjs Category --names Categories --module Catalog --singular categoria --plural categorias --feminino

Cria um cadastro inteiro, com nome e situação: listar, ver, criar, editar e excluir na API e no painel, os testes dos dois
lados e o item no menu. Os outros campos entram depois, à mão, pelas regras do projeto.

  <Nome>              em inglês, no singular, em PascalCase (Customer)
  --singular, --plural  como a pessoa lê, em português e minúsculas (cliente, clientes)
  --feminino          para "a categoria"; sem ele, "o cliente"
  --names <Nomes>     o plural em inglês, quando não é só pôr s (Categories)
  --module <Módulo>   módulo da API; sem ele, o plural em inglês. Se não existir, é criado (de plataforma)
  --grupo <texto>     grupo do menu (Cadastros)
  --icone <Ícone>     ícone do lucide-react (FolderIcon)`;

const PASCAL = /^[A-Z][A-Za-z0-9]{1,39}$/;
const PALAVRAS = /^\p{L}[\p{L}\p{N} -]{1,39}$/u;

/** Customer → Customers; Company → Companies; Box → Boxes. O que foge disso vem em --names. */
export function englishPlural(name) {
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  return /(?:s|x|z|ch|sh)$/i.test(name) ? `${name}es` : `${name}s`;
}

export function parseCadastroArgs(argv) {
  const options = { help: false, name: null, names: null, module: null, singular: null, plural: null, feminino: false, grupo: 'Cadastros', icone: 'FolderIcon' };
  const values = { '--names': 'names', '--module': 'module', '--singular': 'singular', '--plural': 'plural', '--grupo': 'grupo', '--icone': 'icone' };
  const positional = [];
  for (let index = 0; index < argv.length; index++) {
    const [option, inline] = argv[index].startsWith('--') ? argv[index].split(/=(.*)/s) : [argv[index]];
    if (option === '--help' || option === '-h') options.help = true;
    else if (option === '--feminino') options.feminino = true;
    else if (values[option]) {
      const value = (inline ?? argv[++index] ?? '').trim().replace(/\s+/g, ' ');
      if (!value || value.startsWith('--')) throw new UsageError(`${option} precisa de um valor.`);
      options[values[option]] = value;
    } else if (option.startsWith('-')) throw new UsageError(`Opção desconhecida: ${option}. Use --help.`);
    else positional.push(option);
  }
  if (options.help) return options;
  if (positional.length !== 1) throw new UsageError(`Informe o nome do cadastro em inglês, e só ele.\n\n${CADASTRO_USAGE}`);
  options.name = positional[0];
  options.names ??= englishPlural(options.name);
  options.module = (options.module ?? options.names).replace(/^Module\./, '');
  for (const [what, value] of [['o nome', options.name], ['--names', options.names], ['--module', options.module]])
    if (!PASCAL.test(value)) throw new UsageError(`${what} precisa ser PascalCase, em inglês, de 2 a 40 letras e números (ex.: Customer): "${value}".`);
  if (options.name === options.names) throw new UsageError(`"${options.name}" tem o plural igual ao singular: a API precisa de dois nomes. Informe outro em --names (ex.: ${options.name}Items).`);
  if (options.name === options.module) throw new UsageError(`O módulo não pode ter o nome do cadastro ("${options.name}"): o namespace esconderia a classe. Use o plural ou o assunto.`);
  for (const option of ['singular', 'plural']) {
    if (!options[option]) throw new UsageError(`Informe --${option}: é o que a pessoa lê na tela (ex.: --singular cliente --plural clientes).`);
    if (!PALAVRAS.test(options[option])) throw new UsageError(`--${option}: use só letras, números, espaço e hífen: "${options[option]}".`);
  }
  if (!/^[A-Z][A-Za-z0-9]+Icon$/.test(options.icone)) throw new UsageError(`--icone: use o nome do lucide-react com Icon no fim (ex.: UsersIcon): "${options.icone}".`);
  if (!PALAVRAS.test(options.grupo)) throw new UsageError(`--grupo: use só letras, números, espaço e hífen: "${options.grupo}".`);
  return options;
}

const first = (text, change) => text[0][change]() + text.slice(1);
export const slugOf = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** O que cada marca dos modelos vira. As em inglês são nomes de código; as entre chaves, palavras da tela. */
export function wordsOf({ name, names, module, singular, plural, feminino }) {
  const route = kebabCase(names);
  const moduleRoute = kebabCase(module);
  const own = route === moduleRoute; // o módulo é só deste cadastro: a rota não repete o nome
  return {
    code: [
      ['EntityPlural', names], ['EntityName', name], ['entityPlural', first(names, 'toLowerCase')], ['entityName', first(name, 'toLowerCase')],
      ['entity-plural', route], ['entity-name', kebabCase(name)], ['ModuleName', module], ['module-route', moduleRoute],
    ],
    text: {
      singular, plural, Singular: first(singular, 'toUpperCase'), Plural: first(plural, 'toUpperCase'), slug: slugOf(plural),
      rota: own ? '' : `/${route}`, caminhoDaApi: own ? moduleRoute : `${moduleRoute}/${route}`,
      o: feminino ? 'a' : 'o', O: feminino ? 'A' : 'O', e: feminino ? 'a' : 'e', um: feminino ? 'uma' : 'um', Nenhum: feminino ? 'Nenhuma' : 'Nenhum',
      feminino: feminino ? ' feminine' : '',
    },
  };
}

/** Troca as marcas de um modelo, no texto e no caminho do arquivo. Marca que ninguém conhece é defeito do modelo. */
export function fill(template, { code, text }) {
  const filled = template.replace(/\{\{(\w+)\}\}/g, (mark, key) => {
    if (!(key in text)) throw new GeneratorError(`o modelo usa ${mark}, que o gerador não conhece.`);
    return text[key];
  });
  // Numa passada só: o que uma troca escreveu não é trocado de novo (um cadastro EntityName não existe, mas ModuleName pode).
  const marks = new RegExp(code.map(([mark]) => mark).join('|'), 'g');
  const byMark = new Map(code);
  return filled.replace(marks, (mark) => byMark.get(mark));
}

// --- API ----------------------------------------------------------------------------------------------------------------

const insertUsing = (text, namespace) => {
  const line = `using ${namespace};`;
  if (text.includes(`${line}\n`)) return text;
  const lines = text.split('\n');
  const at = lines.findIndex((other) => other.startsWith('using ') && other.localeCompare(line, 'en') > 0);
  const last = lines.findLastIndex((other) => other.startsWith('using '));
  if (last < 0) return `${line}\n\n${text}`;
  lines.splice(at >= 0 ? at : last + 1, 0, line);
  return lines.join('\n');
};

/** Põe o DbSet do cadastro no contexto do módulo, depois dos que já existem. */
export function addDbSet(text, { name, names, module }, file) {
  if (text.includes(`DbSet<${name}>`)) throw new GeneratorError(`${file}: o cadastro ${name} já está no contexto.`);
  const lines = insertUsing(text, `Module.${module}.Domain`).split('\n');
  const anchor = lines.findLastIndex((line) => /^\s*public\s+(?:DbSet<\w+>\s+\w+|override\s+string\s+Schema)\s*=>/.test(line));
  if (anchor < 0) throw new GeneratorError(`${file}: não achei "public override string Schema =>" para pôr o DbSet ao lado.`);
  lines.splice(anchor + 1, 0, `${/^\s*/.exec(lines[anchor])[0]}public DbSet<${name}> ${names} => Set<${name}>();`);
  return lines.join('\n');
}

/** Acrescenta os erros do cadastro ao fim da classe <Módulo>Errors. */
export function addErrors(text, { name, module, singular, feminino }, file) {
  const [o, um, e] = feminino ? ['a', 'uma', 'a'] : ['o', 'um', 'e'];
  if (text.includes(`${name}NotFound`)) throw new GeneratorError(`${file}: os erros de ${name} já existem.`);
  const close = text.trimEnd().lastIndexOf('\n}');
  if (!/public\s+static\s+class\s+\w+Errors/.test(text) || close < 0) throw new GeneratorError(`${file}: não achei a classe de erros do módulo.`);
  const body = text.slice(0, close);
  const members = [
    `public static readonly Error ${name}NotFound = Error.NotFound("${module}.${name}NotFound", "Est${e} ${singular} não existe mais.");`,
    `public static readonly Error ${name}NameTaken = Error.Conflict("${module}.${name}NameTaken", "Já existe ${um} ${singular} com este nome.") with { Field = "name" };`,
    `public static readonly Error ${name}Changed = Error.Conflict("${module}.${name}Changed", "Outra pessoa alterou est${e} ${singular} enquanto você editava. Nada foi gravado.");`,
  ];
  return insertUsing(`${body}${/\{\s*$/.test(body) ? '' : '\n'}\n${members.map((line) => `    ${line}`).join('\n')}\n}\n`.replace(/\{\n\n/, '{\n'), 'Shared.Kernel.Results');
}

/** As três ações do cadastro na trilha, na ordem em que entram no arquivo. */
export function cadastroAuditActions({ name, module, singular, feminino }) {
  const o = feminino ? 'a' : 'o';
  const Singular = first(singular, 'toUpperCase');
  return [['Created', 'criad', 'Create'], ['Updated', 'alterad', 'Update'], ['Deleted', 'excluíd', 'Delete']].map(([suffix, verb, useCase]) => ({
    constant: `${name}${suffix}`, code: `${kebabCase(module)}.${kebabCase(name)}-${suffix.toLowerCase()}`, name: `${Singular} ${verb}${o}`,
    doc: `${Singular} ${verb}${o}, por <c>${useCase}${name}UseCase</c>.`,
  }));
}

/** Troca o texto de exemplo da Description de um módulo recém-criado. */
export const describeModule = (text, plural) =>
  text.replace('Descreva aqui, em pt-BR, o que o módulo resolve, as regras principais e os eventos que publica.', `Cadastro de ${plural}: listar, ver, criar, editar e excluir.`);

// --- painel -------------------------------------------------------------------------------------------------------------

/** Põe o cadastro no menu: no fim do grupo, ou num grupo novo antes dos que já existem, para o trabalho vir primeiro. */
export function addNavigation(text, { title, to, icon, group }, file) {
  if (text.includes(`to: "${to}"`)) throw new GeneratorError(`${file}: o menu já tem ${to}.`);
  const item = [`{`, `  title: "${title}",`, `  to: "${to}",`, `  icon: ${icon},`, `  requiredRole: "Administrator",`, `},`];
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^export const navigation\b.*=\s*\[\s*$/.test(line));
  if (start < 0) throw new GeneratorError(`${file}: não achei "export const navigation... = [".`);
  const title0 = lines.findIndex((line, index) => index > start && line === `    title: "${group}",`);
  if (title0 >= 0) {
    const end = lines.findIndex((line, index) => index > title0 && line === '    ],');
    if (end < 0) throw new GeneratorError(`${file}: não achei o fim dos itens do grupo "${group}".`);
    lines.splice(end, 0, ...item.map((line) => `      ${line}`));
  } else lines.splice(start + 1, 0, '  {', `    title: "${group}",`, '    items: [', ...item.map((line) => `      ${line}`), '    ],', '  },');
  return importIcon(lines.join('\n'), icon, file);
}

function importIcon(text, icon, file) {
  const found = /import \{([^}]*)\} from "lucide-react"/.exec(text);
  if (!found) throw new GeneratorError(`${file}: não achei a importação do lucide-react.`);
  const names = found[1].split(',').map((name) => name.trim()).filter(Boolean);
  if (names.includes(icon)) return text;
  return text.replace(found[0], `import { ${[...names, icon].join(', ')} } from "lucide-react"`);
}

/** Liga a API simulada do cadastro à lista de respostas do modo simulado. */
export function addMockHandlers(text, { entityPlural, file: mock }, file) {
  const handlers = `${entityPlural}Handlers`;
  if (text.includes(handlers)) throw new GeneratorError(`${file}: ${handlers} já está na lista.`);
  const end = text.trimEnd().lastIndexOf('\n]');
  if (end < 0 || !text.includes('export const handlers = [')) throw new GeneratorError(`${file}: não achei "export const handlers = [".`);
  const lines = `${text.slice(0, end)}\n  ...${handlers},${text.slice(end)}`.split('\n');
  const last = lines.findLastIndex((line) => /\bfrom "\.\/[\w-]+"$/.test(line));
  lines.splice(last + 1, 0, `import { ${handlers} } from "./${mock}"`);
  return lines.join('\n');
}
