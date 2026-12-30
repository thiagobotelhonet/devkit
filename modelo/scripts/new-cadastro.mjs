#!/usr/bin/env node
// Cria um cadastro inteiro a partir de scripts/templates/cadastro: API, painel, testes, modo simulado e menu. Nasce com
// nome e situação; os outros campos entram à mão. Se o módulo da API não existir, cria antes, pelo new-module.mjs.
//
// Uso (da raiz): node scripts/new-cadastro.mjs Customer --singular cliente --plural clientes
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  addAuditAction, API, categoryUsedIn, declaredNames, ensureAuditCategory, GeneratorError, moduleInfo, modulePaths, PATHS, shadowedName, UsageError,
} from './lib/api-templates.mjs';
import { applyEdits, at, csharpFiles, exists, listRelative, main, read, root } from './lib/api-templates-dotnet.mjs';
import {
  addDbSet, addErrors, addMockHandlers, addNavigation, cadastroAuditActions, CADASTRO_TEMPLATES, CADASTRO_USAGE, describeModule, fill, parseCadastroArgs, wordsOf,
} from './lib/cadastro.mjs';

const NAVIGATION = 'admin/src/config/navigation.ts';
const MOCKS = 'admin/src/mocks/handlers.ts';

/** Roda um comando do projeto; na falha, lança com o fim da saída. */
function run(command, args, { cwd = root, what }) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' && command === 'corepack' });
  if (result.status !== 0) throw new GeneratorError(`${what} não terminou: ${`${result.stdout ?? ''}\n${result.stderr ?? ''}\n${result.error?.message ?? ''}`.trim().split('\n').slice(-12).join('\n')}`);
}

main((argv) => {
  const options = parseCadastroArgs(argv);
  if (options.help) {
    console.log(CADASTRO_USAGE);
    return 0;
  }
  const { name, names, module } = options;
  const words = wordsOf(options);
  const paths = modulePaths(module);
  const to = `/${words.text.slug}`;

  const newModule = !exists(paths.module);
  if (!newModule && moduleInfo(read(paths.module), paths.module).kind !== 'Platform')
    throw new UsageError(`Module.${module} é de negócio (várias empresas): este gerador só faz cadastro em módulo de plataforma. Use o new-use-case.mjs, com a tela de cada caso.`);
  const declared = declaredNames([...csharpFiles(`${API}/src`), ...csharpFiles(`${API}/tests`)].map((file) => readFileSync(file, 'utf8')));
  for (const type of [name, names]) {
    const shadow = shadowedName(type, declared);
    if (shadow) throw new UsageError(`"${type}" é ${shadow}: o código dos módulos confundiria os dois. Escolha outro nome (ex.: Sales${type}).`);
  }

  // Tudo calculado antes de gravar: arquivo que já existe ou fora do formato para aqui, sem deixar o cadastro pela metade.
  const files = listRelative(CADASTRO_TEMPLATES).map((template) => ({
    path: fill(template.slice(CADASTRO_TEMPLATES.length + 1), words).replaceAll('__slug__', words.text.slug),
    text: fill(read(template), words),
  }));
  const taken = files.find(({ path }) => exists(path));
  if (taken) throw new GeneratorError(`${taken.path} já existe.`);
  const edit = (path, change) => {
    const before = read(path);
    return { path, before, after: change(before, path) };
  };
  const front = [
    edit(NAVIGATION, (text, file) => addNavigation(text, { title: words.text.Plural, to, icon: options.icone, group: options.grupo }, file)),
    edit(MOCKS, (text, file) => addMockHandlers(text, { entityPlural: names[0].toLowerCase() + names.slice(1), file: words.code.find(([mark]) => mark === 'entity-plural')[1] }, file)),
  ];

  console.log(`Criando o cadastro de ${options.plural} (${name}, em Module.${module})...`);
  if (newModule) run(process.execPath, ['scripts/new-module.mjs', module, '--kind', 'platform'], { what: 'a criação do módulo' });

  const category = categoryUsedIn(read(paths.auditActions)) ?? module;
  const categories = ensureAuditCategory({ categories: read(PATHS.auditCategories), names: read(PATHS.auditCategoryNames) },
    { category, name: words.text.Plural, module }, { categories: PATHS.auditCategories, names: PATHS.auditCategoryNames });
  const changed = applyEdits([
    ...front,
    edit(paths.module, (text) => describeModule(text, options.plural)),
    edit(`${paths.folder}/Shared/${module}DbContext.cs`, (text, file) => addDbSet(text, options, file)),
    edit(paths.errors, (text, file) => addErrors(text, options, file)),
    edit(paths.auditActions, (text, file) => cadastroAuditActions(options).reduce((all, action) => addAuditAction(all, { ...action, category }, file), text)),
    { path: PATHS.auditCategories, before: read(PATHS.auditCategories), after: categories.categories },
    { path: PATHS.auditCategoryNames, before: read(PATHS.auditCategoryNames), after: categories.names },
  ]);
  for (const { path, text } of files) {
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), text);
  }

  // O tamanho do nome muda onde a linha quebra e a ordem das importações: o formatador do painel acerta.
  const formatted = [...files.map(({ path }) => path), NAVIGATION, MOCKS].filter((path) => path.startsWith('admin/')).map((path) => path.slice('admin/'.length));
  let notice = null;
  try {
    run('corepack', ['pnpm', 'exec', 'biome', 'check', '--write', ...formatted], { cwd: at('admin'), what: 'o formatador do painel' });
    run('corepack', ['pnpm', 'routes'], { cwd: at('admin'), what: 'o registro das rotas do painel' });
  } catch (error) {
    notice = `${error.message}\nO cadastro foi criado. Em admin/, rode: corepack pnpm install && corepack pnpm format && corepack pnpm routes.`;
  }

  console.log([
    '',
    `Cadastro de ${options.plural} criado: ${to} no painel, api/v1/${words.text.caminhoDaApi} na API.`,
    '',
    'Criado:', ...files.map(({ path }) => `  ${path}`), ...(newModule ? [`  Module.${module}, com o que o new-module.mjs registra`] : []),
    'Mudado:', ...changed.map((path) => `  ${path}`),
    '',
    'Próximos passos:',
    `  1. Campos das regras, dos dois lados. API: Domain/${name}.cs, Shared/${name}Fields.cs, Shared/${name}Response.cs, Shared/Configurations/ e os pedidos de criar e editar. Painel: types/, o formulário, os detalhes e a tabela em admin/src/features/${words.code.find(([mark]) => mark === 'entity-plural')[1]}/, e a simulação em admin/src/mocks/.`,
    `  2. O código de cada regra (RN-...) na frente do nome do teste que a prova.`,
    `  3. Com os campos prontos, uma vez só: node scripts/api-sync.mjs --migration ${module} Add${names}`,
    ...(notice ? ['', `Atenção: ${notice}`] : []),
  ].join('\n'));
  return 0;
});
