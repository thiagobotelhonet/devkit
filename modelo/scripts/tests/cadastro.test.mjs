import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GeneratorError, UsageError } from '../lib/api-templates.mjs';
import {
  addDbSet, addErrors, addMockHandlers, addNavigation, cadastroAuditActions, CADASTRO_TEMPLATES, describeModule, englishPlural, fill, parseCadastroArgs, slugOf, wordsOf,
} from '../lib/cadastro.mjs';

// O gerador de cadastro (scripts/new-cadastro.mjs): argumentos, palavras dos modelos e as edições que ligam o cadastro à
// API e ao painel. O cadastro gerado é provado de ponta a ponta em outro lugar, com banco e navegador.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const text = (path) => readFileSync(join(root, path), 'utf8');
const usage = (argv, pattern) => assert.throws(() => parseCadastroArgs(argv), (error) => error instanceof UsageError && error.exitCode === 2 && pattern.test(error.message));
const broken = (action, pattern) => assert.throws(action, (error) => error instanceof GeneratorError && pattern.test(error.message));

const cliente = parseCadastroArgs(['Customer', '--singular', 'cliente', '--plural', 'clientes']);
const categoria = parseCadastroArgs(['Category', '--module', 'Catalog', '--singular=categoria', '--plural=categorias', '--feminino']);

test('os argumentos têm padrão: plural em inglês, módulo e grupo do menu', () => {
  assert.deepEqual(cliente, {
    help: false, name: 'Customer', names: 'Customers', module: 'Customers', singular: 'cliente', plural: 'clientes', feminino: false, grupo: 'Cadastros', icone: 'FolderIcon',
  });
  assert.equal(categoria.names, 'Categories');
  assert.equal(parseCadastroArgs(['--help']).help, true);
  for (const [name, plural] of [['Company', 'Companies'], ['Box', 'Boxes'], ['Branch', 'Branches'], ['Survey', 'Surveys']]) assert.equal(englishPlural(name), plural);
});

test('argumento que falta ou não serve é recusado com o que fazer', () => {
  usage([], /nome do cadastro em inglês/);
  usage(['customer', '--singular', 'cliente', '--plural', 'clientes'], /PascalCase/);
  usage(['Customer', '--plural', 'clientes'], /Informe --singular/);
  usage(['Customer', '--singular', '--plural', 'clientes'], /--singular precisa de um valor/);
  usage(['Customer', '--singular', 'cliente"', '--plural', 'clientes'], /só letras/);
  usage(['Series', '--names', 'Series', '--singular', 'série', '--plural', 'séries'], /plural igual ao singular/);
  usage(['Customer', '--module', 'Customer', '--singular', 'cliente', '--plural', 'clientes'], /não pode ter o nome do cadastro/);
  usage(['Customer', '--singular', 'cliente', '--plural', 'clientes', '--icone', 'users'], /lucide-react/);
  usage(['Customer', '--cor', 'azul'], /Opção desconhecida/);
});

test('as marcas viram o nome no código e a palavra na tela', () => {
  assert.equal(fill('EntityPlural entityName entity-plural ModuleName module-route', wordsOf(categoria)), 'Categories category categories Catalog catalog');
  assert.equal(fill('{{Nenhum}} {{singular}} cadastrad{{o}} · {{um}} · est{{e}} · {{Plural}}', wordsOf(categoria)), 'Nenhuma categoria cadastrada · uma · esta · Categorias');
  assert.equal(fill('{{Nenhum}} {{singular}} cadastrad{{o}} · {{um}} · est{{e}}', wordsOf(cliente)), 'Nenhum cliente cadastrado · um · este');
  assert.equal(slugOf('formas de pagamento'), 'formas-de-pagamento');
  assert.equal(slugOf('produções'), 'producoes');
  broken(() => fill('{{cor}}', wordsOf(cliente)), /não conhece/);
});

test('a rota da API não repete o nome quando o módulo é só do cadastro', () => {
  assert.deepEqual([wordsOf(cliente).text.rota, wordsOf(cliente).text.caminhoDaApi], ['', 'customers']);
  assert.deepEqual([wordsOf(categoria).text.rota, wordsOf(categoria).text.caminhoDaApi], ['/categories', 'catalog/categories']);
});

test('todo modelo se preenche sem sobrar marca', () => {
  const files = readdirSync(join(root, CADASTRO_TEMPLATES), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  assert.ok(files.length > 25);
  for (const file of files) {
    const path = join(file.parentPath, file.name);
    for (const words of [wordsOf(cliente), wordsOf(categoria)]) {
      const filled = fill(readFileSync(path, 'utf8'), words) + fill(file.name, words);
      assert.doesNotMatch(filled, /\{\{\w+\}\}|entity-(?:name|plural)|[eE]ntity(?:Name|Plural)|ModuleName|module-route/, path);
    }
  }
});

test('API: o contexto e os erros recebem o cadastro, e o segundo entra depois do primeiro', () => {
  const context = 'using Microsoft.EntityFrameworkCore;\nusing Shared.Data;\n\npublic sealed class CatalogDbContext\n{\n    public override string Schema => SchemaName;\n}\n';
  const once = addDbSet(context, categoria, 'x.cs');
  assert.match(once, /using Microsoft\.EntityFrameworkCore;\nusing Module\.Catalog\.Domain;\nusing Shared\.Data;/);
  assert.match(once, /Schema => SchemaName;\n {4}public DbSet<Category> Categories => Set<Category>\(\);\n\}/);
  assert.match(addDbSet(once, { ...categoria, name: 'Brand', names: 'Brands' }, 'x.cs'), /Set<Category>\(\);\n {4}public DbSet<Brand> Brands/);
  broken(() => addDbSet(once, categoria, 'x.cs'), /já está no contexto/);

  const empty = 'namespace Module.Catalog.Domain;\n\npublic static class CatalogErrors\n{\n}\n';
  const errors = addErrors(empty, categoria, 'x.cs');
  assert.ok(errors.startsWith('using Shared.Kernel.Results;\n\nnamespace Module.Catalog.Domain;'));
  assert.match(errors, /"Esta categoria não existe mais\."[\s\S]+"Já existe uma categoria com este nome\."\) with \{ Field = "name" \}/);
  assert.match(addErrors(errors, { ...categoria, name: 'Brand', singular: 'marca' }, 'x.cs'), /Nada foi gravado\."\);\n\n {4}public static readonly Error BrandNotFound/);
  broken(() => addErrors(errors, categoria, 'x.cs'), /já existem/);
});

test('API: as ações da trilha saem em português, com o gênero certo', () => {
  assert.deepEqual(cadastroAuditActions(categoria).map(({ code, name }) => [code, name]), [
    ['catalog.category-created', 'Categoria criada'], ['catalog.category-updated', 'Categoria alterada'], ['catalog.category-deleted', 'Categoria excluída'],
  ]);
  assert.equal(cadastroAuditActions(cliente)[2].name, 'Cliente excluído');
  const template = readdirSync(join(root, 'back/templates'), { recursive: true }).find((file) => file.endsWith('Module.cs') && file.includes('Shared'));
  assert.match(describeModule(text(`back/templates/${template}`), 'clientes'), /Cadastro de clientes: listar/);
});

const MENU = `import type { LinkProps } from "@tanstack/react-router"
import { type LucideIcon, UsersIcon } from "lucide-react"

export const navigation: NavigationGroup[] = [
  {
    title: "Administração",
    items: [
      {
        title: "Usuários",
        to: "/usuarios",
        icon: UsersIcon,
      },
    ],
  },
]
`;
const MOCKS = `import { HttpResponse, http } from "msw"
import { apiUrl } from "./problem"

export const handlers = [
  http.get(apiUrl("identity/users/me"), () => HttpResponse.json({})),
]
`;

test('painel: o menu ganha o grupo antes dos outros, e o segundo cadastro entra no mesmo grupo', () => {
  const item = { title: 'Clientes', to: '/clientes', icon: 'FolderIcon', group: 'Cadastros' };
  const menu = addNavigation(MENU, item, 'navigation.ts');
  const both = addNavigation(menu, { ...item, title: 'Categorias', to: '/categorias', icon: 'TagsIcon' }, 'navigation.ts');
  const order = ['title: "Cadastros"', 'title: "Clientes"', 'title: "Categorias"', 'title: "Administração"', 'title: "Usuários"'].map((part) => both.indexOf(part));
  assert.ok(order.every((at) => at > 0));
  assert.deepEqual(order, order.toSorted((a, b) => a - b));
  assert.match(both, /import \{ type LucideIcon, UsersIcon, FolderIcon, TagsIcon \} from "lucide-react"/);
  broken(() => addNavigation(both, item, 'navigation.ts'), /já tem \/clientes/);
});

test('painel: a API simulada do cadastro entra na lista de respostas', () => {
  const handlers = addMockHandlers(MOCKS, { entityPlural: 'customers', file: 'customers' }, 'handlers.ts');
  assert.match(handlers, /from "\.\/problem"\nimport \{ customersHandlers \} from "\.\/customers"/);
  assert.match(handlers, /\n {2}\.\.\.customersHandlers,\n\]\n$/);
  broken(() => addMockHandlers(handlers, { entityPlural: 'customers', file: 'customers' }, 'handlers.ts'), /já está na lista/);
});

// Nomes que projeto nenhum usa: aqui o menu e a simulação são os de verdade, já com os cadastros que o projeto criou.
test('os arquivos de verdade do painel têm onde o gerador mexe', () => {
  const menu = addNavigation(text('admin/src/config/navigation.ts'), { title: 'Prova', to: '/prova-do-gerador', icon: 'FolderIcon', group: 'Prova do gerador' }, 'navigation.ts');
  assert.ok(menu.includes('title: "Prova do gerador"') && menu.includes('to: "/prova-do-gerador"'));
  assert.match(addMockHandlers(text('admin/src/mocks/handlers.ts'), { entityPlural: 'generatorProofs', file: 'generator-proofs' }, 'handlers.ts'), /\.\.\.generatorProofsHandlers,/);
});
