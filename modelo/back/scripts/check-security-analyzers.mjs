// Confere que as regras da categoria Security dos analyzers do .NET continuam erro de build em back/src.
// A severidade que o globalconfig do SDK dá a cada regra vence a linha por categoria do .editorconfig, então cada regra
// precisa estar listada lá. Este script compara a lista com o globalconfig Security do SDK que o global.json escolhe:
// regra nova de um SDK novo, sem linha no .editorconfig, seria só aviso, e o build passaria com ela.
// Também recusa NoWarn com regra de segurança: supressão é pontual, com justificativa (NET-65, em docs/padroes/indice.md).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const api = resolve(dirname(fileURLToPath(import.meta.url)), '..'); // o script mora em back/scripts
const dotnet = args => execFileSync('dotnet', args, { cwd: api, encoding: 'utf8' }).trim();

// O SDK que o global.json escolhe, e o nível "latest" dele, como o Microsoft.NET.Sdk.Analyzers.targets calcula.
const version = dotnet(['--version']);
const listed = dotnet(['--list-sdks']).split(/\r?\n/).map(line => line.match(/^(\S+) \[(.+)\]$/)).find(m => m?.[1] === version);
if (!listed) throw new Error(`SDK ${version} não aparece em dotnet --list-sdks.`);
const sdk = join(listed[2], version, 'Sdks', 'Microsoft.NET.Sdk');
const targets = readFileSync(join(sdk, 'targets', 'Microsoft.NET.Sdk.Analyzers.targets'), 'utf8');
const latest = targets.match(/<_LatestAnalysisLevel>([\d.]+)<\/_LatestAnalysisLevel>/)?.[1];
if (!latest) throw new Error('Não achei o _LatestAnalysisLevel do SDK ' + version + '.');

const props = readFileSync(join(api, 'Directory.Build.props'), 'utf8');
if (!/<AnalysisLevelSecurity>latest-all<\/AnalysisLevelSecurity>/.test(props))
  throw new Error('back/Directory.Build.props precisa de <AnalysisLevelSecurity>latest-all</AnalysisLevelSecurity>: sem ele, CA2100, CA3001 a CA3012, CA5394 e outras ficam desligadas.');

const level = latest.replace(/(\.0)*$/, '');
const config = join(sdk, 'analyzers', 'build', 'config', `analysislevelsecurity_${level}_all.globalconfig`);
if (!existsSync(config)) throw new Error('O SDK não tem ' + config + '; confira como ele nomeia o globalconfig da categoria Security.');
const sdkRules = [...readFileSync(config, 'utf8').matchAll(/^dotnet_diagnostic\.(\w+)\.severity\s*=/gm)].map(m => m[1]);
if (sdkRules.length === 0) throw new Error('Nenhuma regra lida de ' + config + '.');

// Linhas da seção [src/**.cs] do back/.editorconfig.
const editorconfig = readFileSync(join(api, '.editorconfig'), 'utf8').split(/\r?\n/);
const start = editorconfig.findIndex(line => line.trim() === '[src/**.cs]');
if (start < 0) throw new Error('back/.editorconfig não tem a seção [src/**.cs].');
const end = editorconfig.findIndex((line, index) => index > start && line.trim().startsWith('['));
const section = editorconfig.slice(start + 1, end < 0 ? undefined : end).map(line => line.trim());
if (!section.includes('dotnet_analyzer_diagnostic.category-Security.severity = error'))
  throw new Error('A seção [src/**.cs] do back/.editorconfig perdeu a linha da categoria Security.');
const errors = new Set(section.map(line => line.match(/^dotnet_diagnostic\.(\w+)\.severity = error$/)?.[1]).filter(Boolean));
const missing = sdkRules.filter(rule => !errors.has(rule));
if (missing.length)
  throw new Error(`O SDK ${version} tem regra Security fora da seção [src/**.cs] do back/.editorconfig: ${missing.join(', ')}. Acrescente cada uma com severidade error e corrija o que o build acusar.`);

// NoWarn com regra de segurança em props, targets ou csproj desliga o gate para o projeto inteiro.
const security = new Set([...sdkRules, 'EF1002']);
function msbuildFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (['bin', 'obj', 'artifacts', 'node_modules'].includes(entry.name) || entry.name.startsWith('.')) return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? msbuildFiles(path) : /\.(props|targets|csproj)$/.test(entry.name) ? [path] : [];
  });
}
const suppressed = msbuildFiles(api).flatMap(file =>
  [...readFileSync(file, 'utf8').matchAll(/<NoWarn[^>]*>([^<]*)<\/NoWarn>/g)]
    .flatMap(m => m[1].split(/[;,\s]+/))
    .filter(rule => security.has(rule))
    .map(rule => `${relative(api, file)}: ${rule}`));
if (suppressed.length) throw new Error('NoWarn com regra de segurança: ' + suppressed.join('; ') + '. Suprima no ponto, com justificativa.');

console.log(`PASS: as ${sdkRules.length} regras Security do SDK ${version} (nível ${level}) são erro em back/src, e nenhum NoWarn as desliga.`);
