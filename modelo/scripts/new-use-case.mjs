#!/usr/bin/env node
// Cria um caso de uso num módulo da API pelo template do projeto (back/templates/use-case), com os seis tipos do slice
// e o teste (EXT-04). Na escrita, declara a ação de negócio da trilha (EXT-07); em módulo de negócio, a tela (EXT-05).
// Nenhuma instalação global: o template vem da pasta deste clone.
//
// Uso (da raiz):
//   node scripts/new-use-case.mjs <Módulo> <Nome> --write [--screen <módulo>.<tela>]
//   node scripts/new-use-case.mjs <Módulo> <Nome> --read [--screen <módulo>.<tela>]
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import {
  addAuditAction, addScreen, API, categoryUsedIn, declaredNames, ensureAuditCategory, GeneratorError, kebabCase, moduleInfo,
  modulePaths, parseUseCaseArgs, PATHS, phraseOf, screenConstantOf, screensOf, shadowedName, SHORT_NAMES, SOLUTION, UsageError,
  USE_CASE_USAGE,
} from './lib/api-templates.mjs';
import { applyEdits, csharpFiles, exists, installTemplates, instantiate, listRelative, main, read } from './lib/api-templates-dotnet.mjs';

main((argv) => {
  const options = parseUseCaseArgs(argv);
  if (options.help) {
    console.log(USE_CASE_USAGE);
    return 0;
  }
  const { module, name, write } = options;
  const paths = modulePaths(module);
  if (!exists(paths.module))
    throw new GeneratorError(`não achei ${paths.module}: o módulo existe? Informe o nome sem o prefixo Module. (Billing para Module.Billing).`);
  const { kind, route } = moduleInfo(read(paths.module), paths.module);
  const business = kind === 'Business';
  const slice = `${paths.folder}/UseCases/${name}`;
  const testFile = `${paths.tests}/${name}Tests.cs`;
  const useCaseRoute = kebabCase(name);

  if (exists(slice)) throw new GeneratorError(`${slice} já existe.`);
  if (exists(testFile)) throw new GeneratorError(`${testFile} já existe.`);
  // O AuditActionDeclarationTests acha o caso de uso pelo arquivo de mesmo nome em back/src/modules, e o WithName vira o
  // operationId do OpenAPI: os dois precisam ser únicos na API inteira.
  const sources = csharpFiles(PATHS.modules);
  const twin = sources.find((file) => basename(file) === `${name}UseCase.cs`);
  if (twin) throw new GeneratorError(`já existe um ${name}UseCase.cs (${twin}); o nome do caso de uso é único na API.`);
  const endpointName = sources.find((file) => readFileSync(file, 'utf8').includes(`.WithName("${name}")`));
  if (endpointName) throw new GeneratorError(`o endpoint ${name} já existe (${endpointName}); escolha outro nome.`);
  const shadow = shadowedName(name, declaredNames([...csharpFiles(`${API}/src`), ...csharpFiles(`${API}/tests`)].map((file) => readFileSync(file, 'utf8'))));
  if (shadow)
    throw new UsageError(`"${name}" é ${shadow}: o namespace UseCases.${name} esconderia esse nome nos casos de uso de Module.${module}, e o build quebraria. Use o nome da intenção (ex.: Register${name}, Get${name}).`);

  const edits = [];
  const edit = (path, change) => {
    const before = read(path);
    const entry = { path, before, after: change(before, path) };
    edits.push(entry);
    return entry;
  };

  // Tela: só em módulo de negócio. Sem --screen, vale a única tela do módulo; tela nova entra em <Módulo>Screens.
  let screen = null;
  if (!business && options.screen)
    throw new UsageError(`Module.${module} é de plataforma: caso de uso de plataforma não declara tela (DB-API-21). Tire o --screen.`);
  if (business) {
    if (!exists(paths.screens))
      throw new GeneratorError(`${paths.screens} não existe: o módulo de negócio guarda ali as telas que os casos de uso declaram (public const string <Tela> = "<módulo>.<tela>";).`);
    const screens = screensOf(read(paths.screens));
    if (options.screen) {
      screen = screens.find((s) => s.code === options.screen) ?? { constant: screenConstantOf(options.screen), code: options.screen, created: true };
      if (screen.created) edit(paths.screens, (text, file) => addScreen(text, screen, file));
    } else if (screens.length === 1) screen = screens[0];
    else
      throw new UsageError(`Module.${module} tem ${screens.length} telas: informe --screen com uma delas (${screens.map((s) => s.code).join(', ') || 'nenhuma declarada'}) ou com o código de uma tela nova.`);
  }

  // Ação de negócio: toda escrita declara a sua (DB-API-20). A categoria é a que o módulo já usa ou uma com o nome dele.
  let action = null;
  let category = null;
  if (write) {
    if (!exists(paths.auditActions))
      throw new GeneratorError(`${paths.auditActions} não existe: a escrita declara a ação de negócio na lista All desse arquivo (EXT-07).`);
    const actions = read(paths.auditActions);
    category = { category: categoryUsedIn(actions) ?? module, name: phraseOf(module), module };
    action = { constant: name, code: `${route}.${useCaseRoute}`, name: phraseOf(name), category: category.category };
    edit(paths.auditActions, (text, file) => addAuditAction(text, action, file));
    const ensured = ensureAuditCategory(
      { categories: read(PATHS.auditCategories), names: read(PATHS.auditCategoryNames) },
      category,
      { categories: PATHS.auditCategories, names: PATHS.auditCategoryNames },
    );
    category.created = ensured.created;
    edits.push(
      { path: PATHS.auditCategories, before: read(PATHS.auditCategories), after: ensured.categories },
      { path: PATHS.auditCategoryNames, before: read(PATHS.auditCategoryNames), after: ensured.names },
    );
  }

  console.log(`Criando ${name} em Module.${module} (${write ? 'escrita' : 'consulta'}${screen ? `, tela ${screen.code}` : ''})...`);
  installTemplates();
  instantiate(SHORT_NAMES.useCase, name, {
    module,
    route,
    useCaseRoute,
    write,
    business,
    ...(screen ? { screenConstant: screen.constant } : {}),
  });
  const changed = applyEdits(edits);

  const verb = write ? `POST api/v1/${route}/${useCaseRoute}` : `GET api/v1/${route}/${useCaseRoute}/{id}`;
  const key = business ? `[Command("${route}:{TenantId}")]` : '[Command]';
  const steps = [
    `Contrato: troque o campo de exemplo do ${name}Request e do ${name}Response pelos reais, em inglês, e as regras do ${name}Validator, cada uma com WithMessage (NET-03, NET-31).`,
    write
      ? `Caso de uso: troque o NotImplementedException pela regra e pela gravação, depois da ação já declarada, com os erros em ${basename(paths.errors)} (NET-21). A chave ${key} vem do conjunto de invariantes (ARQ-14).`
      : `Caso de uso: troque o NotImplementedException pela consulta, com TagWith("${module}.${name}"), AsNoTracking e projeção (NET-40 a NET-42), e o "não encontrado" em ${basename(paths.errors)}.`,
    `Endpoint: confira a rota (${verb}) e escreva o resumo e a descrição em pt-BR, com os erros e quem pode executar (NET-37, NET-39).`,
  ];
  if (write)
    steps.push(
      `Trilha: revise o código da ação "${action.code}" (é contrato, no formato módulo.fato) e o nome "${action.name}" em pt-BR, em ${basename(paths.auditActions)}${category.created ? `, e o nome da categoria nova ${category.category} ("${category.name}") em AuditActionCategoryNames.cs` : ''}.`,
    );
  steps.push(
    business
      ? `Acesso: a policy consulta a tela ${screen.code} (Escrita com [Command], Leitura sem ele); com dono do recurso a conferir, componha com a conferência no servidor (SAP-14) e acrescente o caso ao teste.`
      : 'Acesso: a policy nasce negando. Escreva a regra e troque o teste pela matriz permitido e negado (EXT-03, TAP-06).',
    `Confira com dotnet build ${SOLUTION} e dotnet test ${SOLUTION}.`,
  );

  console.log([
    '',
    `${name} criado em Module.${module}: ${write ? `escrita (${key})` : 'consulta, sem [Command]'}, ${verb}${screen ? `, tela ${screen.code} em ${write ? 'Escrita' : 'Leitura'}` : ''}.`,
    '',
    'Criado:',
    ...[...listRelative(slice), testFile].map((file) => `  ${file}`),
    ...(changed.length ? ['Alterado:', ...changed.map((file) => `  ${file}`)] : []),
    '',
    'Próximos passos:',
    ...steps.map((step, index) => `  ${index + 1}. ${step}`),
  ].join('\n'));
  return 0;
});
