import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  addAuditAction, addProjectReference, addScreen, addToSolution, auditCategoriesOf, categoryUsedIn, declaredNames,
  ensureAuditCategory, implementsContract, kebabCase, moduleInfo, parseModuleArgs, parseUseCaseArgs, PATHS, phraseOf,
  registerAuditActions, screenConstantOf, screensOf, shadowedName, SHORT_NAMES, SOLUTION, TEMPLATES, UsageError,
} from '../lib/api-templates.mjs';

// Os geradores da API (scripts/new-module.mjs e scripts/new-use-case.mjs): argumentos, nomes derivados e as edições que
// registram o módulo e o caso de uso.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const text = (path) => readFileSync(join(root, path), 'utf8');
const csharpIn = (folder) =>
  readdirSync(join(root, folder), { recursive: true }).filter((file) => file.endsWith('.cs')).map((file) => `${folder}/${file.replaceAll('\\', '/')}`);
const usage = (action, pattern) => assert.throws(action, (error) => error instanceof UsageError && error.exitCode === 2 && pattern.test(error.message));

test('módulo: nome, Kind e tela', () => {
  assert.deepEqual(parseModuleArgs(['Billing', '--kind', 'business', '--screen', 'billing.invoices']), {
    help: false, name: 'Billing', kind: 'Business', screen: 'billing.invoices',
  });
  assert.equal(parseModuleArgs(['Settings', '--kind=platform']).kind, 'Platform');
  assert.equal(parseModuleArgs(['--help']).help, true);
  usage(() => parseModuleArgs(['Billing']), /--kind business ou --kind platform/);
  usage(() => parseModuleArgs(['Billing', '--kind', 'business']), /--screen/);
  usage(() => parseModuleArgs(['Billing', '--kind', 'platform', '--screen', 'billing.x']), /plataforma não declara tela/);
  usage(() => parseModuleArgs(['billing', '--kind', 'platform']), /PascalCase/);
  usage(() => parseModuleArgs(['Identity', '--kind', 'platform']), /reservado/);
  usage(() => parseModuleArgs(['ModuleBilling', '--kind', 'platform']), /reservado/);
  usage(() => parseModuleArgs(['Billing', '--kind', 'business', '--screen', 'Billing.Invoices']), /não é código de tela/);
  usage(() => parseModuleArgs(['Billing', '--kind', 'business', '--screen', 'invoices']), /não é código de tela/);
  usage(() => parseModuleArgs(['Billing', '--kind']), /--kind precisa de um valor/);
  usage(() => parseModuleArgs(['Billing', '--tipo', 'negocio']), /Opção desconhecida/);
});

test('caso de uso: módulo, nome, escrita ou consulta e tela', () => {
  assert.deepEqual(parseUseCaseArgs(['Module.Billing', 'RegisterInvoice', '--write']), {
    help: false, module: 'Billing', name: 'RegisterInvoice', write: true, screen: null,
  });
  assert.equal(parseUseCaseArgs(['Billing', 'GetInvoice', '--read', '--screen', 'billing.invoice-detail']).screen, 'billing.invoice-detail');
  usage(() => parseUseCaseArgs(['Billing', 'GetInvoice']), /--write .* ou --read/);
  usage(() => parseUseCaseArgs(['Billing', 'GetInvoice', '--read', '--write']), /não os dois/);
  usage(() => parseUseCaseArgs(['Billing', 'GetInvoiceUseCase', '--read']), /sufixo/);
  usage(() => parseUseCaseArgs(['Billing', '--read']), /módulo e o nome/);
  usage(() => parseUseCaseArgs(['Billing', 'get-invoice', '--read']), /PascalCase/);
});

test('nomes derivados: rota, frase e constante da tela', () => {
  assert.equal(kebabCase('Billing'), 'billing');
  assert.equal(kebabCase('InvoiceManagement'), 'invoice-management');
  assert.equal(kebabCase('HTTPGateway'), 'http-gateway');
  assert.equal(kebabCase('GetInvoice2Summary'), 'get-invoice2-summary');
  assert.equal(phraseOf('RegisterInvoice'), 'Register invoice');
  assert.equal(screenConstantOf('billing.invoices'), 'Invoices');
  assert.equal(screenConstantOf('billing.invoice-list'), 'InvoiceList');
  assert.equal(screenConstantOf('sales.orders.list'), 'OrdersList');
});

test('referência de projeto ao lado das dos módulos, com barra normal, uma vez só', () => {
  const project = '<ItemGroup>\n    <ProjectReference Include="../../shared/Shared.WebHost/Shared.WebHost.csproj" />\n\n    <ProjectReference Include="../../modules/Module.Identity/Module.Identity.csproj" />\n    <ProjectReference Include="../../modules/Module.Audit/Module.Audit.csproj" />\n\n</ItemGroup>\n';
  const added = addProjectReference(project, '../../modules/Module.Billing/Module.Billing.csproj', 'Host.Api.csproj');
  assert.match(added, /Module\.Audit\.csproj" \/>\n {4}<ProjectReference Include="\.\.\/\.\.\/modules\/Module\.Billing\/Module\.Billing\.csproj" \/>\n\n<\/ItemGroup>/);
  assert.equal(addProjectReference(added, '../../modules/Module.Billing/Module.Billing.csproj', 'x'), added);
  assert.throws(() => addProjectReference('<Project />', 'x', 'vazio.csproj'), /vazio\.csproj/);
});

test('projeto na pasta /src/modules/ da solução, em ordem alfabética', () => {
  const solution = '<Solution>\n  <Folder Name="/src/modules/">\n    <Project Path="src/modules/Module.Audit/Module.Audit.csproj" />\n    <Project Path="src/modules/Module.Identity/Module.Identity.csproj" />\n  </Folder>\n</Solution>\n';
  const added = addToSolution(solution, 'src/modules/Module.Billing/Module.Billing.csproj', 'x.slnx');
  assert.deepEqual(added.match(/Module\.\w+(?=\/)/g), ['Module.Audit', 'Module.Billing', 'Module.Identity']);
  assert.equal(addToSolution(added, 'src/modules/Module.Billing/Module.Billing.csproj', 'x'), added);
  assert.match(addToSolution(solution, 'src/modules/Module.Zeta/Module.Zeta.csproj', 'x'), /Identity\.csproj" \/>\n {4}<Project Path="src\/modules\/Module\.Zeta/);
  assert.throws(() => addToSolution('<Solution />', 'x', 'y.slnx'), /\/src\/modules\//);
});

test('ação de negócio: constante antes do All, descritor no fim dele, código único', () => {
  const actions = 'public static class BillingAuditActions\n{\n    /// <summary>As ações.</summary>\n    public static IReadOnlyList<AuditActionDescriptor> All { get; } =\n    [\n    ];\n}\n';
  const action = { constant: 'RegisterInvoice', code: 'billing.register-invoice', name: 'Register invoice', category: 'Billing' };
  const added = addAuditAction(actions, action, 'x.cs');
  assert.match(added, /public const string RegisterInvoice = "billing\.register-invoice";\n\n {4}\/\/\/ <summary>As ações\.<\/summary>/);
  assert.match(added, /\[\n {8}new\(RegisterInvoice, "Register invoice", nameof\(AuditActionCategory\.Billing\)\),\n {4}\];/);
  assert.equal(categoryUsedIn(added), 'Billing');
  assert.equal(categoryUsedIn(actions), null);
  assert.throws(() => addAuditAction(added, action, 'x.cs'), /já existe/);
  assert.throws(() => addAuditAction('class X {}', action, 'y.cs'), /y\.cs/);
});

test('nome à sombra: tipo do .NET, de pacote ou da API, de primeiro nível', () => {
  const sources = [
    'namespace Shared.Kernel.Results;\n\npublic sealed record Result(bool Ok);\n\n[AttributeUsage(AttributeTargets.Class)]\npublic sealed class CommandAttribute : Attribute;\n',
    'namespace Tests.Integration.Infra;\n\npublic static class TenancyScenario\n{\n    public sealed record Tenants(Guid Alpha);\n}\n',
    '// public class Comentado {}\nnamespace Module.Audit.Migrations\n{\n    public partial class Initial : Migration\n    {\n        private sealed class Interna {}\n    }\n}\n',
    'namespace Module.Billing.Domain;\r\n\r\ninternal sealed partial class Invoice;\r\n',
  ];
  const declared = declaredNames(sources);
  assert.deepEqual([...declared].sort(), ['Command', 'CommandAttribute', 'Initial', 'Invoice', 'Result', 'TenancyScenario']);
  for (const name of ['Task', 'Activity', 'Guid', 'System', 'Microsoft', 'Json', 'Should']) assert.match(shadowedName(name, declared), /do \.NET ou de pacote/, name);
  for (const name of ['Result', 'Command', 'Invoice']) assert.match(shadowedName(name, declared), /da própria API/, name);
  for (const name of ['Billing', 'Tenancy', 'Tenants', 'Kernel', 'Storage', 'Interna']) assert.equal(shadowedName(name, declared), null, name);

  // O modelo de verdade: os tipos da API que um módulo novo esconderia.
  const real = declaredNames(['back/src/shared/Shared.Kernel', 'back/src/shared/Shared.Http'].flatMap((folder) => csharpIn(folder)).map(text));
  for (const name of ['Result', 'Error', 'Screen']) assert.ok(real.has(name), name);
});

test('categoria da trilha: os membros do enum', () => {
  // Cada módulo novo acrescenta a sua categoria: aqui só importa ler as que já vinham.
  assert.deepEqual(auditCategoriesOf(text(PATHS.auditCategories)).slice(0, 2), ['Users', 'Security']);
  assert.deepEqual(auditCategoriesOf('public enum AuditActionCategory\r\n{\r\n    Users = 1,\r\n    Billing\r\n}\r\n'), ['Users', 'Billing']);
  assert.deepEqual(auditCategoriesOf('class X {}'), []);
});

test('categoria da trilha: membro do enum e nome, só quando falta', () => {
  const categories = 'public enum AuditActionCategory\n{\n    /// <summary>Usuários.</summary>\n    Users,\n\n    /// <summary>Segurança.</summary>\n    Security\n}\n';
  const names = '    {\n        [AuditActionCategory.Users] = "Usuários",\n        [AuditActionCategory.Security] = "Segurança",\n    };\n';
  const files = { categories: 'a.cs', names: 'b.cs' };
  const result = ensureAuditCategory({ categories, names }, { category: 'Billing', name: 'Billing', module: 'Billing' }, files);
  assert.equal(result.created, true);
  assert.match(result.categories, /Security,\n\n {4}\/\/\/ <summary>Ações do <c>Module\.Billing<\/c>\.<\/summary>\n {4}Billing,\n\}/);
  assert.match(result.names, /"Segurança",\n {8}\[AuditActionCategory\.Billing\] = "Billing",/);
  const again = ensureAuditCategory({ categories: result.categories, names: result.names }, { category: 'Billing', name: 'x', module: 'x' }, files);
  assert.deepEqual([again.created, again.categories, again.names], [false, result.categories, result.names]);
});

test('telas do módulo: leitura e tela nova depois da última', () => {
  const screens = 'internal static class BillingScreens\n{\n    public const string Invoices = "billing.invoices";\n}\n';
  assert.deepEqual(screensOf(screens), [{ constant: 'Invoices', code: 'billing.invoices' }]);
  const added = addScreen(screens, { constant: 'InvoiceList', code: 'billing.invoice-list' }, 'x.cs');
  assert.deepEqual(screensOf(added).map((s) => s.code), ['billing.invoices', 'billing.invoice-list']);
  assert.throws(() => addScreen(screens, { constant: 'Invoices', code: 'billing.other' }, 'x.cs'), /já existe/);
});

test('Kind e rota do módulo, e implementação de contrato', () => {
  assert.deepEqual(moduleInfo('public ModuleKind Kind => ModuleKind.Business;\npublic string RoutePrefix => "billing";', 'm.cs'), {
    kind: 'Business', route: 'billing',
  });
  assert.throws(() => moduleInfo('class X {}', 'm.cs'), /m\.cs/);
  assert.ok(implementsContract('internal sealed class Grants(Db db) : IScreenAccessResolver\n{', 'IScreenAccessResolver'));
  assert.ok(!implementsContract('// IScreenAccessResolver ainda não existe', 'IScreenAccessResolver'));
});

test('os arquivos de verdade do projeto têm onde os geradores mexem', () => {
  const project = 'Module.GeneratorProbe/Module.GeneratorProbe.csproj';
  assert.match(addToSolution(text(SOLUTION), `src/modules/${project}`, SOLUTION), /Module\.GeneratorProbe\.csproj/);
  for (const [path, include] of [[PATHS.host, `../../modules/${project}`], [PATHS.unitTests, `../../src/modules/${project}`], [PATHS.architectureTests, `../../src/modules/${project}`]])
    assert.match(addProjectReference(text(path), include, path), /Module\.GeneratorProbe\.csproj/, path);
  assert.match(registerAuditActions(text(PATHS.declaredAuditActions), 'GeneratorProbe', PATHS.declaredAuditActions), /using Module\.GeneratorProbe\.Domain;[\s\S]*\.\. GeneratorProbeAuditActions\.All,[\s\S]*typeof\(GeneratorProbeAuditActions\)\.Assembly,/);
  const category = ensureAuditCategory(
    { categories: text(PATHS.auditCategories), names: text(PATHS.auditCategoryNames) },
    { category: 'GeneratorProbe', name: 'Prova', module: 'GeneratorProbe' },
    { categories: PATHS.auditCategories, names: PATHS.auditCategoryNames },
  );
  assert.match(category.categories, /^\s*GeneratorProbe,$/m);
  assert.match(category.names, /\[AuditActionCategory\.GeneratorProbe\] = "Prova",/);

  // Os arquivos do template de módulo que o gerador de caso de uso edita depois.
  const module = `${TEMPLATES.module}/src/modules/Module.ModuleName`;
  assert.deepEqual(moduleInfo(text(`${module}/Shared/ModuleNameModule.cs`).replace(/#if \(business\)[\s\S]*?#else\r?\n/, ''), 'x'), { kind: 'Platform', route: 'module-route' });
  assert.deepEqual(screensOf(text(`${module}/Shared/ModuleNameScreens.cs`)), [{ constant: 'ScreenConstant', code: 'screen-code' }]);
  const action = { constant: 'UseCaseName', code: 'module-route.use-case-route', name: 'Use case name', category: 'ModuleName' };
  assert.match(addAuditAction(text(`${module}/Domain/ModuleNameAuditActions.cs`), action, 'x'), /new\(UseCaseName,/);
});

test('o nome curto de cada template é o que os scripts usam', () => {
  assert.equal(JSON.parse(text(`${TEMPLATES.module}/.template.config/template.json`)).shortName, SHORT_NAMES.module);
  assert.equal(JSON.parse(text(`${TEMPLATES.useCase}/.template.config/template.json`)).shortName, SHORT_NAMES.useCase);
});
