#!/usr/bin/env node
// Cria um módulo da API pelo template do projeto (back/templates/module) e o registra onde o padrão exige (EXT-01): a
// solução, o Host.Api, o Tests.Unit, o Tests.Architecture e o catálogo de ações dos testes da trilha. Depois restaura a
// solução, que grava os packages.lock.json. Nenhuma instalação global: o template vem da pasta deste clone.
//
// Uso (da raiz):
//   node scripts/new-module.mjs <Nome> --kind business --screen <módulo>.<tela>
//   node scripts/new-module.mjs <Nome> --kind platform
import { readFileSync } from 'node:fs';
import {
  addProjectReference, addToSolution, API, auditCategoriesOf, declaredNames, GeneratorError, implementsContract, kebabCase, MODULE_USAGE, modulePaths,
  parseModuleArgs, PATHS, registerAuditActions, screenConstantOf, shadowedName, SHORT_NAMES, SOLUTION, UsageError,
} from './lib/api-templates.mjs';
import {
  applyEdits, csharpFiles, exists, installTemplates, instantiate, listRelative, main, read, restore,
} from './lib/api-templates-dotnet.mjs';

main((argv) => {
  const options = parseModuleArgs(argv);
  if (options.help) {
    console.log(MODULE_USAGE);
    return 0;
  }
  const { name, kind, screen } = options;
  const business = kind === 'Business';
  const route = kebabCase(name);
  const paths = modulePaths(name);
  const screenConstant = business ? screenConstantOf(screen) : '';

  if (!exists(SOLUTION)) throw new GeneratorError(`não achei a solução ${SOLUTION}: rode da raiz do projeto.`);
  if (exists(paths.folder)) throw new GeneratorError(`${paths.folder} já existe.`);
  if (exists(paths.tests)) throw new GeneratorError(`${paths.tests} já existe: o teste do módulo novo iria para lá.`);
  const routeTaken = csharpFiles(PATHS.modules).find((file) => readFileSync(file, 'utf8').includes(`RoutePrefix => "${route}"`));
  if (routeTaken) throw new GeneratorError(`a rota api/v1/${route} já é de outro módulo (${routeTaken}).`);
  const shadow = shadowedName(name, declaredNames([...csharpFiles(`${API}/src`), ...csharpFiles(`${API}/tests`)].map((file) => readFileSync(file, 'utf8'))));
  if (shadow)
    throw new UsageError(`"${name}" é ${shadow}: o namespace Module.${name} esconderia esse nome no código dos módulos, e o build quebraria. Escolha outro nome do domínio.`);
  if (auditCategoriesOf(read(PATHS.auditCategories)).includes(name))
    throw new UsageError(`"${name}" já é categoria da trilha de auditoria (AuditActionCategory.${name}), de outro módulo: as ações dos dois se misturariam. Escolha outro nome do domínio.`);

  // Todas as edições antes de gerar: arquivo fora do formato para aqui, sem deixar o módulo pela metade.
  const edit = (path, change) => {
    const before = read(path);
    return { path, before, after: change(before, path) };
  };
  const project = `Module.${name}/Module.${name}.csproj`;
  const edits = [
    edit(SOLUTION, (text, file) => addToSolution(text, `src/modules/${project}`, file)),
    edit(PATHS.host, (text, file) => addProjectReference(text, `../../modules/${project}`, file)),
    edit(PATHS.unitTests, (text, file) => addProjectReference(text, `../../src/modules/${project}`, file)),
    edit(PATHS.architectureTests, (text, file) => addProjectReference(text, `../../src/modules/${project}`, file)),
    edit(PATHS.declaredAuditActions, (text, file) => registerAuditActions(text, name, file)),
  ];

  console.log(`Criando Module.${name} (${business ? `negócio, tela ${screen}` : 'plataforma'}, rota api/v1/${route})...`);
  installTemplates();
  instantiate(SHORT_NAMES.module, name, {
    kind,
    route,
    ...(business ? { screen, screenConstant } : {}),
  });
  const registered = applyEdits(edits);
  console.log('Restaurando a solução para gravar os packages.lock.json...');
  try {
    restore(SOLUTION);
  } catch (error) {
    // O módulo já está no disco e registrado: diz o estado, como terminar e como desfazer.
    throw new GeneratorError(
      `${error.message}\n\nModule.${name} foi criado (${paths.folder}, ${paths.tests}) e registrado (${registered.join(', ')}), mas os packages.lock.json não foram gravados. ` +
        `Corrija o motivo acima e rode: dotnet restore ${SOLUTION}. Para desfazer: git checkout -- ${registered.join(' ')} && git clean -fd ${paths.folder} ${paths.tests}`,
    );
  }

  const steps = [
    `Descreva o módulo em pt-BR no Description de ${paths.module}: é o texto da tag no Scalar.`,
    `Crie os casos de uso: node scripts/new-use-case.mjs ${name} <Nome> --write (escrita) ou --read (consulta).`,
    `Entidade nova: mapeie em Shared/Configurations/ com IsTenantData() ou IsGlobalData(); dado de tenant tem ITenantEntity e RLS na migração (EXT-06), e a migração sai do dotnet ef (docs/padroes/back.md, "Migrações EF").`,
  ];
  if (business) {
    steps.push(`A tela ${screen} precisa existir no catálogo do módulo dono das telas.`);
    const production = csharpFiles(PATHS.modules).map((file) => readFileSync(file, 'utf8'));
    const missing = ['IScreenAccessResolver', 'ITenantMembershipResolver'].filter(
      (contract) => !production.some((text) => implementsContract(text, contract)),
    );
    if (missing.length)
      steps.push(
        `Atenção: nenhum módulo de produção implementa ${missing.join(' nem ')}. Depois do primeiro caso de uso, a API e o job migrate só sobem quando existir o dono do catálogo de telas e do vínculo com o tenant (DB-API-21, DB-API-16); os testes de integração usam os resolvers dos módulos de prova.`,
      );
  }
  steps.push(
    business
      ? `Confira com dotnet build ${SOLUTION} e, depois do primeiro caso de uso, dotnet test ${SOLUTION}: o teste de arquitetura reprova módulo de negócio sem tela declarada. Faça commit com os packages.lock.json.`
      : `Confira com dotnet build ${SOLUTION} e dotnet test ${SOLUTION}, e faça commit com os packages.lock.json.`,
  );
  steps.push(
    'O ambiente local aplica a migração do módulo novo no próximo compose up; voltar depois para um branch sem ela faz o migrate parar com "Banco incompatível" (NET-52), e o banco local volta só com down -v, que apaga os dados.',
  );

  console.log([
    '',
    `Module.${name} criado: ${business ? `negócio (Kind Business), com a tela ${screen} em ${name}Screens.${screenConstant}` : 'plataforma (Kind Platform)'}, rota api/v1/${route}.`,
    '',
    'Criado:',
    ...[...listRelative(paths.folder), ...listRelative(paths.tests)].map((file) => `  ${file}`),
    'Registrado em:',
    ...registered.map((file) => `  ${file}`),
    '  packages.lock.json novos e alterados (dotnet restore)',
    '',
    'Próximos passos:',
    ...steps.map((step, index) => `  ${index + 1}. ${step}`),
  ].join('\n'));
  return 0;
});
