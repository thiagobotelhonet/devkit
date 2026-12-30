// Peças dos geradores da API (scripts/new-module.mjs e scripts/new-use-case.mjs): leitura dos argumentos, os nomes
// derivados e as edições de texto que registram o que o dotnet new criou. Funções puras, sem processo nem disco, para
// os testes de scripts/tests/api-templates.test.mjs; quem lê, grava e chama o dotnet são os scripts.
//
// Cada edição devolve o texto novo e lança GeneratorError quando não acha onde mexer: os scripts calculam todas as
// edições antes de gerar qualquer arquivo, para um arquivo fora do formato esperado não deixar o projeto pela metade.

export const API = 'back';
export const SOLUTION = 'back/DevkitProduto.slnx';
// Nomes curtos próprios do projeto: dois projetos na mesma máquina
// nunca disputam o nome, mesmo que alguém instale os templates fora da pasta isolada abaixo.
export const SHORT_NAMES = { module: 'devkit-produto-module', useCase: 'devkit-produto-use-case' };
export const TEMPLATES = { module: 'back/templates/module', useCase: 'back/templates/use-case' };
// Os templates são instalados numa pasta do próprio clone, fora do Git, e não no registro global do dotnet new: dois
// clones (ou worktrees) do mesmo projeto teriam o mesmo nome curto apontando para pastas diferentes.
export const HIVE = 'back/artifacts/templates-hive';

export const PATHS = {
  host: 'back/src/hosts/Host.Api/Host.Api.csproj',
  unitTests: 'back/tests/Tests.Unit/Tests.Unit.csproj',
  architectureTests: 'back/tests/Tests.Architecture/Tests.Architecture.csproj',
  declaredAuditActions: 'back/tests/Tests.Unit/Audit/DeclaredAuditActions.cs',
  auditCategories: 'back/src/shared/Shared.Contracts.Modules/Audit/AuditActionCategory.cs',
  auditCategoryNames: 'back/src/modules/Module.Audit/Domain/AuditActionCategoryNames.cs',
  modules: 'back/src/modules',
};

export const modulePaths = (name) => ({
  folder: `${PATHS.modules}/Module.${name}`,
  project: `${PATHS.modules}/Module.${name}/Module.${name}.csproj`,
  module: `${PATHS.modules}/Module.${name}/Shared/${name}Module.cs`,
  screens: `${PATHS.modules}/Module.${name}/Shared/${name}Screens.cs`,
  auditActions: `${PATHS.modules}/Module.${name}/Domain/${name}AuditActions.cs`,
  errors: `${PATHS.modules}/Module.${name}/Domain/${name}Errors.cs`,
  tests: `back/tests/Tests.Unit/${name}`,
});

/** Erro de uso (argumento errado): saída 2. */
export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.exitCode = 2;
  }
}

/** Algo no projeto impede a geração: saída 1. */
export class GeneratorError extends Error {
  constructor(message) {
    super(message);
    this.exitCode = 1;
  }
}

// Identificador C# em PascalCase, em inglês (IDI-02): vira projeto, namespace, schema e nome de tipo.
const PASCAL = /^[A-Z][A-Za-z0-9]{1,59}$/;
// Código de tela do catálogo: <módulo>.<tela>, em kebab-case, com um ou mais pontos (DB-API-21).
const SCREEN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*)+$/;
// Os módulos e as pastas que o modelo já usa e que um módulo novo não pode repetir nem sombrear.
const RESERVED = new Set(['Shared', 'Module', 'Modules', 'Host', 'Tests', 'Audit', 'Identity', 'Email', 'Support']);

// O módulo vira o namespace Module.<Nome>, e o caso de uso, Module.<Módulo>.UseCases.<Nome>. Para o código de dentro
// desses namespaces, o nome simples passa a ser o namespace: um módulo Task (ou Activity, Result, System) faz o
// "Task<...>" dos outros módulos virar erro de build (CS0118, CS0234). Estes são os tipos e as raízes de namespace do
// .NET e dos pacotes que o código dos módulos usa pelo nome simples; os tipos e namespaces da própria API saem dos
// fontes (declaredNames).
const LIBRARY_NAMES = new Set([
  // raízes de namespace: só a primeira parte de um nome qualificado (System.Text.Json) é procurada nos namespaces de fora
  'System', 'Microsoft', 'Npgsql', 'FluentValidation', 'Shouldly', 'Xunit', 'NSubstitute', 'OpenTelemetry', 'Serilog', 'Polly',
  'Testcontainers', 'NetArchTest', 'Scalar',
  // tipos
  'Task', 'ValueTask', 'CancellationToken', 'Activity', 'ActivitySource', 'ActivityKind', 'Meter', 'Counter', 'Histogram',
  'Json', 'JsonElement', 'JsonDocument', 'Options',
  'Guid', 'DateTime', 'DateTimeOffset', 'DateOnly', 'TimeOnly', 'TimeSpan', 'TimeProvider', 'Encoding', 'StringBuilder',
  'CultureInfo', 'Assembly', 'Regex', 'Exception', 'Math', 'Convert', 'Array', 'List', 'Dictionary', 'HashSet', 'Enumerable',
  'Func', 'Action', 'Type', 'Attribute', 'Enum', 'Uri', 'Path', 'File', 'Directory', 'Stream', 'Environment', 'String', 'Object',
  'Nullable', 'Random', 'Console', 'Version', 'Index', 'Range', 'Lazy', 'Tuple', 'Span', 'Memory', 'Buffer',
  'DbContext', 'DbSet', 'ModelBuilder', 'Migration', 'MigrationBuilder', 'EntityTypeBuilder', 'ValueConverter', 'EF',
  'Results', 'TypedResults', 'HttpContext', 'HttpResults', 'StatusCodes', 'ProblemDetails', 'ClaimsPrincipal', 'Claim',
  'AbstractValidator', 'ValidationResult', 'NpgsqlConnection', 'NpgsqlException', 'PostgresException', 'JsonSerializer',
  'Fact', 'Theory', 'InlineData', 'MemberData', 'Assert', 'Should', 'Substitute', 'Arg',
]);

/**
 * Tipos de primeiro nível declarados nos fontes C# (class, record, struct, interface, enum): são os que o código dos
 * módulos usa pelo nome simples. Tipo aninhado (TenancyScenario.Tenants) e parte de namespace não ficam à sombra.
 */
export function declaredNames(sources) {
  const names = new Set();
  for (const source of sources) {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replaceAll('\r\n', '\n');
    // Com namespace de arquivo (namespace X;), o tipo de primeiro nível fica na coluna 0; com bloco (migrações do EF),
    // num nível de recuo.
    const indent = /^namespace\s+[\w.]+\s*;/m.test(code) ? 0 : 4;
    const declaration = /^( *)(?:\[[^\]\n]*\]\s*)*(?:(?:public|internal|private|protected|static|sealed|abstract|partial|readonly|file|unsafe|ref)\s+)*(?:class|record(?:\s+struct|\s+class)?|struct|interface|enum)\s+([A-Z]\w*)/gm;
    for (const m of code.matchAll(declaration)) {
      if (m[1].length > indent) continue;
      names.add(m[2]);
      // [Command] e [Screen] usam o nome sem o sufixo Attribute.
      if (/.Attribute$/.test(m[2])) names.add(m[2].slice(0, -'Attribute'.length));
    }
  }
  return names;
}

/** Os membros do enum AuditActionCategory: a categoria da trilha de cada módulo. */
export function auditCategoriesOf(categories) {
  const body = /enum\s+AuditActionCategory\s*\{([\s\S]*?)\n\}/.exec(categories.replaceAll('\r\n', '\n'));
  return body ? [...body[1].replace(/\/\/\/.*$/gm, '').matchAll(/^\s*(\w+)\s*(?:=\s*\d+\s*)?,?\s*$/gm)].map((m) => m[1]) : [];
}

/** Diz por que o nome não serve para módulo ou caso de uso (a sombra do namespace), ou null. */
export function shadowedName(name, declared) {
  if (LIBRARY_NAMES.has(name)) return 'um tipo ou namespace do .NET ou de pacote que a API usa';
  if (declared.has(name)) return 'um tipo ou namespace da própria API';
  return null;
}

export const MODULE_USAGE = `Uso: node scripts/new-module.mjs <Nome> --kind business --screen <módulo>.<tela>
     node scripts/new-module.mjs <Nome> --kind platform

Cria back/src/modules/Module.<Nome> (IModule, DbContext, telemetria, erros, ações da trilha e migração inicial) e o
teste em back/tests/Tests.Unit/<Nome>, e registra o módulo na solução, no Host.Api, no Tests.Unit, no
Tests.Architecture e no catálogo de ações dos testes. Depois roda o dotnet restore, que grava os packages.lock.json.

  <Nome>             PascalCase, em inglês (Billing vira Module.Billing, rota api/v1/billing)
  --kind business    módulo de negócio: telas do catálogo por tenant (DB-API-21); pede --screen
  --kind platform    módulo de plataforma: atende quem administra o produto, sem tela
  --screen <código>  primeira tela do catálogo, em inglês, no formato <módulo>.<tela> (ex.: billing.invoices)`;

export const USE_CASE_USAGE = `Uso: node scripts/new-use-case.mjs <Módulo> <Nome> --write [--screen <código>]
     node scripts/new-use-case.mjs <Módulo> <Nome> --read [--screen <código>]

Cria back/src/modules/Module.<Módulo>/UseCases/<Nome>/ (Request, Response, Validator, UseCase, Endpoint e
AccessPolicy) e o teste em back/tests/Tests.Unit/<Módulo>/<Nome>Tests.cs.

  <Módulo>           módulo existente, sem o prefixo Module. (Billing para Module.Billing)
  <Nome>             PascalCase, em inglês, pela intenção (ARQ-12): RegisterInvoice, GetInvoice
  --write            escrita: [Command], ação de negócio declarada na trilha e POST
  --read             consulta: sem [Command], GET por id
  --screen <código>  tela do catálogo, só em módulo de negócio; sem ela, vale a única tela do módulo`;

/** Lê os argumentos do new-module. */
export function parseModuleArgs(argv) {
  const options = { help: false, name: null, kind: null, screen: null };
  const positional = [];
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--kind' || arg.startsWith('--kind=')) options.kind = valueOf(argv, arg, () => argv[++index], '--kind');
    else if (arg === '--screen' || arg.startsWith('--screen=')) options.screen = valueOf(argv, arg, () => argv[++index], '--screen');
    else if (arg.startsWith('-')) throw new UsageError(`Opção desconhecida: ${arg}. Use --help.`);
    else positional.push(arg);
  }
  if (options.help) return options;
  if (positional.length !== 1) throw new UsageError(`Informe o nome do módulo, e só ele.\n\n${MODULE_USAGE}`);
  options.name = validName(positional[0], 'o nome do módulo');
  if (RESERVED.has(options.name) || /^Module(?=[A-Z0-9]|$)/.test(options.name))
    throw new UsageError(`"${options.name}" é nome reservado do modelo ou repete o prefixo Module.: escolha o nome do domínio.`);
  const kind = { business: 'Business', platform: 'Platform' }[options.kind ?? ''];
  if (!kind) throw new UsageError('Informe --kind business ou --kind platform: o módulo declara o Kind, sem valor padrão (EXT-02).');
  options.kind = kind;
  if (kind === 'Business') {
    if (!options.screen) throw new UsageError('Módulo de negócio pede a primeira tela do catálogo: --screen <módulo>.<tela> (DB-API-21).');
    options.screen = validScreen(options.screen);
  } else if (options.screen) throw new UsageError('Módulo de plataforma não declara tela: tire o --screen ou use --kind business.');
  return options;
}

/** Lê os argumentos do new-use-case. */
export function parseUseCaseArgs(argv) {
  const options = { help: false, module: null, name: null, write: null, screen: null };
  const positional = [];
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--write' || arg === '--read') {
      const write = arg === '--write';
      if (options.write !== null && options.write !== write) throw new UsageError('Use --write ou --read, não os dois.');
      options.write = write;
    } else if (arg === '--screen' || arg.startsWith('--screen=')) options.screen = valueOf(argv, arg, () => argv[++index], '--screen');
    else if (arg.startsWith('-')) throw new UsageError(`Opção desconhecida: ${arg}. Use --help.`);
    else positional.push(arg);
  }
  if (options.help) return options;
  if (positional.length !== 2) throw new UsageError(`Informe o módulo e o nome do caso de uso.\n\n${USE_CASE_USAGE}`);
  options.module = validName(positional[0].replace(/^Module\./, ''), 'o módulo');
  options.name = validName(positional[1], 'o nome do caso de uso');
  if (/(UseCase|Request|Response|Validator|Endpoint|AccessPolicy)$/.test(options.name))
    throw new UsageError(`"${options.name}" já termina com um sufixo dos tipos do slice: informe só a intenção (ex.: RegisterInvoice).`);
  if (options.write === null)
    throw new UsageError('Informe --write (escrita com [Command]) ou --read (consulta): a escolha muda a transação, a tela e a trilha.');
  if (options.screen) options.screen = validScreen(options.screen);
  return options;
}

function valueOf(argv, arg, next, option) {
  const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : next();
  if (!value || value.startsWith('-')) throw new UsageError(`${option} precisa de um valor.`);
  return value.trim();
}

function validName(value, what) {
  if (!PASCAL.test(value))
    throw new UsageError(`${what} precisa ser PascalCase, em inglês, de 2 a 60 letras e números (ex.: Billing, RegisterInvoice): "${value}".`);
  return value;
}

function validScreen(value) {
  if (!SCREEN.test(value))
    throw new UsageError(`--screen: "${value}" não é código de tela. Use <módulo>.<tela>, minúsculo, em inglês, com hífen entre as palavras (ex.: billing.invoices).`);
  return value;
}

/** Billing → billing; InvoiceManagement → invoice-management; HTTPGateway → http-gateway. */
export function kebabCase(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

/** Palavras do identificador, como texto: RegisterInvoice → "Register invoice". Ponto de partida, a revisar em pt-BR. */
export function phraseOf(name) {
  const words = kebabCase(name).split('-');
  return [words[0][0].toUpperCase() + words[0].slice(1), ...words.slice(1)].join(' ');
}

/** Constante da tela em <Módulo>Screens, a partir do código sem o módulo: billing.invoice-list → InvoiceList. */
export function screenConstantOf(code) {
  return code
    .split('.')
    .slice(1)
    .flatMap((part) => part.split('-'))
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('');
}

// --- leitura do código do módulo ------------------------------------------------------------------------------------

/** Kind e RoutePrefix declarados no IModule. */
export function moduleInfo(text, file) {
  const kind = /\bKind\s*=>\s*ModuleKind\.(Business|Platform)\b/.exec(text)?.[1];
  const route = /\bRoutePrefix\s*=>\s*"([^"]+)"/.exec(text)?.[1];
  if (!kind || !route) throw new GeneratorError(`${file}: não achei o Kind (ModuleKind.Business ou Platform) e o RoutePrefix do módulo.`);
  return { kind, route };
}

/** As telas declaradas em <Módulo>Screens, na ordem do arquivo. */
export function screensOf(text) {
  return [...text.matchAll(/public\s+const\s+string\s+(\w+)\s*=\s*"([^"]+)"\s*;/g)].map(([, constant, code]) => ({ constant, code }));
}

/** Acrescenta uma tela a <Módulo>Screens, depois da última. */
export function addScreen(text, { constant, code }, file) {
  const lines = text.split('\n');
  const last = lines.findLastIndex((line) => /^\s*public\s+const\s+string\s+\w+\s*=/.test(line));
  if (last < 0) throw new GeneratorError(`${file}: não achei as constantes das telas (public const string ... = "módulo.tela";).`);
  if (screensOf(text).some((screen) => screen.constant === constant))
    throw new GeneratorError(`${file}: a constante ${constant} já existe com outro código; escolha outro código de tela.`);
  lines.splice(last + 1, 0, `${indentOf(lines[last])}public const string ${constant} = "${code}";`);
  return lines.join('\n');
}

// --- registro do módulo -----------------------------------------------------------------------------------------------

/**
 * Acrescenta a referência de projeto depois da última referência a módulo (a convenção do modelo, com barra normal em
 * qualquer sistema, que o dotnet add reference não segue no Windows). Já presente, devolve o texto como está.
 */
export function addProjectReference(text, include, file) {
  if (text.includes(`Include="${include}"`)) return text;
  const lines = text.split('\n');
  const toModule = lines.findLastIndex((line) => /<ProjectReference\s+Include="[^"]*\/modules\/Module\./.test(line));
  const anchor = toModule >= 0 ? toModule : lines.findLastIndex((line) => /<ProjectReference\s/.test(line));
  if (anchor < 0) throw new GeneratorError(`${file}: não achei nenhum <ProjectReference> para pôr a referência ao lado.`);
  lines.splice(anchor + 1, 0, `${indentOf(lines[anchor])}<ProjectReference Include="${include}" />`);
  return lines.join('\n');
}

/** Acrescenta o projeto à pasta /src/modules/ da solução (.slnx), em ordem alfabética. */
export function addToSolution(text, projectPath, file) {
  if (text.includes(`Path="${projectPath}"`)) return text;
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /<Folder\s+Name="\/src\/modules\/"\s*>/.test(line));
  const end = start < 0 ? -1 : lines.findIndex((line, index) => index > start && /<\/Folder>/.test(line));
  if (start < 0 || end < 0) throw new GeneratorError(`${file}: não achei a pasta <Folder Name="/src/modules/"> da solução.`);
  const projects = lines.slice(start + 1, end);
  const indent = projects.length ? indentOf(projects[0]) : `${indentOf(lines[start])}  `;
  const after = projects.findIndex((line) => (/Path="([^"]+)"/.exec(line)?.[1] ?? '').localeCompare(projectPath, 'en') > 0);
  lines.splice(after < 0 ? end : start + 1 + after, 0, `${indent}<Project Path="${projectPath}" />`);
  return lines.join('\n');
}

/**
 * Põe as ações do módulo na lista escrita dos testes da trilha (Tests.Unit/Audit/DeclaredAuditActions.cs): os
 * descritores e o assembly de onde saem as constantes, para o AuditActionCatalogTests cruzar os dois (EXT-07).
 */
export function registerAuditActions(text, module, file) {
  if (text.includes(`${module}AuditActions.All`)) return text;
  let lines = text.split('\n');
  const descriptor = lines.findLastIndex((line) => /^\s*\.\.\s*\w+AuditActions\.All,\s*$/.test(line));
  const assembly = lines.findLastIndex((line) => /^\s*typeof\(\w+AuditActions\)\.Assembly,\s*$/.test(line));
  if (descriptor < 0 || assembly < 0)
    throw new GeneratorError(`${file}: não achei a lista dos descritores (".. <Módulo>AuditActions.All,") e a dos assemblies ("typeof(<Módulo>AuditActions).Assembly,").`);
  // A segunda inserção vem antes, para o índice da primeira continuar valendo.
  const [first, second] = descriptor < assembly ? [descriptor, assembly] : [assembly, descriptor];
  for (const index of [second, first]) {
    const line = index === descriptor ? `.. ${module}AuditActions.All,` : `typeof(${module}AuditActions).Assembly,`;
    lines.splice(index + 1, 0, `${indentOf(lines[index])}${line}`);
  }
  lines = addUsing(lines, `Module.${module}.Domain`);
  return lines.join('\n');
}

function addUsing(lines, namespace) {
  const directive = `using ${namespace};`;
  if (lines.includes(directive)) return lines;
  const usings = lines.map((line, index) => ({ line, index })).filter(({ line }) => /^using\s+[\w.]+;\s*$/.test(line));
  if (!usings.length) return [directive, ...lines];
  const ofModules = usings.filter(({ line }) => line.startsWith('using Module.'));
  const after = ofModules.find(({ line }) => line.localeCompare(directive, 'en') > 0);
  const at = after ? after.index : (ofModules.at(-1) ?? usings.at(-1)).index + 1;
  return [...lines.slice(0, at), directive, ...lines.slice(at)];
}

// --- ação de negócio da trilha (escrita) --------------------------------------------------------------------------------

/** A categoria que as ações do módulo já usam, ou null. */
export function categoryUsedIn(text) {
  return /nameof\(AuditActionCategory\.(\w+)\)/.exec(text)?.[1] ?? null;
}

/** Acrescenta a constante da ação e o descritor dela ao All de <Módulo>AuditActions. */
export function addAuditAction(text, { constant, code, name, category, doc }, file) {
  if (new RegExp(`\\bconst\\s+string\\s+${constant}\\b`).test(text))
    throw new GeneratorError(`${file}: a ação ${constant} já existe.`);
  if (text.includes(`"${code}"`)) throw new GeneratorError(`${file}: o código de ação "${code}" já existe.`);
  const lines = text.split('\n');
  const all = lines.findIndex((line) => /\bIReadOnlyList<AuditActionDescriptor>\s+All\b/.test(line));
  const end = all < 0 ? -1 : lines.findIndex((line, index) => index > all && /^\s*\];\s*$/.test(line));
  if (all < 0 || end < 0)
    throw new GeneratorError(`${file}: não achei a lista "public static IReadOnlyList<AuditActionDescriptor> All { get; } = [ ... ];".`);
  const memberIndent = indentOf(lines[all]);
  lines.splice(end, 0, `${indentOf(lines[end])}    new(${constant}, "${name}", nameof(AuditActionCategory.${category})),`);
  let docStart = all;
  while (docStart > 0 && lines[docStart - 1].trim().startsWith('///')) docStart--;
  lines.splice(
    docStart,
    0,
    `${memberIndent}/// <summary>${doc ?? `Registrada por <c>${constant}UseCase</c>. Troque por uma frase sobre o fato, em pt-BR.`}</summary>`,
    `${memberIndent}public const string ${constant} = "${code}";`,
    '',
  );
  return lines.join('\n');
}

/**
 * Garante a categoria no enum AuditActionCategory e o nome dela em AuditActionCategoryNames (DB-API-20). Devolve os dois
 * textos, iguais quando a categoria já existe.
 */
export function ensureAuditCategory({ categories, names }, { category, name, module }, files) {
  const body = /enum\s+AuditActionCategory\s*\{([\s\S]*?)\n\}/.exec(categories);
  if (!body) throw new GeneratorError(`${files.categories}: não achei o enum AuditActionCategory.`);
  const members = [...body[1].replace(/\/\/\/.*$/gm, '').matchAll(/^\s*(\w+)\s*(?:=\s*\d+\s*)?,?\s*$/gm)].map((m) => m[1]);
  if (members.includes(category)) return { categories, names, created: false };
  const lines = categories.split('\n');
  const close = lines.findIndex((line, index) => index > lines.findIndex((l) => /enum\s+AuditActionCategory\b/.test(l)) && /^\}\s*$/.test(line));
  const lastMember = lines.slice(0, close).findLastIndex((line) => /^\s*\w+\s*,?\s*$/.test(line) && !/^\s*\{\s*$/.test(line));
  if (close < 0 || lastMember < 0) throw new GeneratorError(`${files.categories}: não achei o fim do enum AuditActionCategory.`);
  if (!lines[lastMember].trimEnd().endsWith(',')) lines[lastMember] = `${lines[lastMember].trimEnd()},`;
  const indent = indentOf(lines[lastMember]);
  lines.splice(close, 0, '', `${indent}/// <summary>Ações do <c>Module.${module}</c>.</summary>`, `${indent}${category},`);

  const nameLines = names.split('\n');
  const lastName = nameLines.findLastIndex((line) => /^\s*\[AuditActionCategory\.\w+\]\s*=\s*".*",\s*$/.test(line));
  if (lastName < 0) throw new GeneratorError(`${files.names}: não achei o dicionário "[AuditActionCategory.X] = \\"Nome\\",".`);
  nameLines.splice(lastName + 1, 0, `${indentOf(nameLines[lastName])}[AuditActionCategory.${category}] = "${name}",`);
  return { categories: lines.join('\n'), names: nameLines.join('\n'), created: true };
}

// --- conferências ---------------------------------------------------------------------------------------------------------

/** Implementa o contrato numa classe de produção? Basta a declaração da classe citar a interface. */
export function implementsContract(text, contract) {
  return new RegExp(`\\bclass\\s+\\w+[^{;]*:[^{;]*\\b${contract}\\b`).test(text);
}

const indentOf = (line) => /^\s*/.exec(line)[0];
