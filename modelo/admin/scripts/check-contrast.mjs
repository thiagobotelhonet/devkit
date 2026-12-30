// Confere o contraste das cores do tema (DB-WEB-18, WCAG 2.2 AA). Lê os tokens
// de src/styles.css, nos temas claro (:root) e escuro (.dark), e mede cada par
// da lista PAIRS: texto pede 4,5:1, e a borda do campo, 3:1 (WCAG 1.4.11).
//
//   node scripts/check-contrast.mjs [--css <arquivo>] [--all]
//
// Roda no pnpm verify. Lê cor em hexadecimal (#rgb, #rrggbb, com ou sem
// alfa), oklch(), rgb() e var(--token). O fundo translúcido de uma classe como
// bg-destructive/10 é composto sobre a superfície embaixo, como o navegador
// faz; o color-mix(in oklab, ...) dos avisos (toasts) é misturado em Oklab.
// --all mostra todos os pares, e não só os que falham: serve para escolher a
// paleta da marca. Saída 0 quando todo par passa, 1 quando algum fica abaixo
// do mínimo e 2 quando o arquivo não dá para ler (token que falta, cor num
// formato que o script não lê).
//
// Mudou a classe de cor de um componente (a fração de um fundo translúcido,
// um texto com transparência) ou criou um token de texto? Mude a lista abaixo
// na mesma mudança.
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

const TEXT = 4.5
const NON_TEXT = 3

export const THEMES = { light: "claro", dark: "escuro" }

/** Uma camada misturada em Oklab, como o color-mix dos avisos do Sonner. */
const mixOklab = (token, percent, base) => ({ mix: token, percent, base })

/** Os fundos translúcidos que o botão e o selo destructive usam. */
const DESTRUCTIVE_TINTS = {
  light: ["destructive/10", "destructive/20"],
  dark: ["destructive/20", "destructive/30"],
}

/** Onde o botão destructive aparece: telas, cartões, janelas e o rodapé da
 * janela de confirmação (AlertDialogFooter, bg-muted/50 sobre o popover). */
const DESTRUCTIVE_SURFACES = [
  ["background"],
  ["card"],
  ["popover"],
  ["canvas"],
  ["popover", "muted/50"],
]

const STATUS = ["success", "warning", "info", "destructive"]

/**
 * Cada par: `text` é a cor da frente (token, com `/n` para a transparência em
 * %); `on` são as camadas do fundo, da de baixo para a de cima; `min` é o
 * contraste mínimo; `themes` limita o par a um tema; `where` diz onde ele
 * aparece.
 */
export const PAIRS = [
  // Texto sobre as superfícies.
  { text: "foreground", on: ["background"], where: "texto da página" },
  { text: "card-foreground", on: ["card"], where: "texto do cartão" },
  {
    text: "popover-foreground",
    on: ["popover"],
    where: "texto de menu e janela",
  },
  {
    text: "foreground",
    on: ["canvas"],
    where: "texto sobre o fundo da página",
  },
  ...["background", "card", "popover", "muted", "canvas"].map((surface) => ({
    text: "muted-foreground",
    on: [surface],
    where: "texto secundário",
  })),
  {
    text: "foreground/60",
    on: ["muted"],
    where: "aba não escolhida (tabs.tsx)",
  },
  {
    text: "foreground/60",
    on: ["background"],
    where: "aba não escolhida, variante line",
  },
  {
    text: "foreground",
    on: ["muted"],
    where: "botão ghost e outline com o mouse em cima",
  },
  // A cor cheia e o texto sobre ela.
  { text: "primary-foreground", on: ["primary"], where: "botão padrão" },
  {
    text: "primary-foreground",
    on: ["primary-hover"],
    where: "botão padrão com o mouse em cima",
  },
  {
    text: "primary-foreground/80",
    on: ["primary"],
    where: "descrição do cartão de escolha marcado",
  },
  {
    text: "brand-foreground",
    on: ["brand"],
    where: "ação principal (AppButton brand)",
  },
  {
    text: "brand-foreground",
    on: ["brand-hover"],
    where: "ação principal com o mouse em cima",
  },
  {
    text: "brand-mark",
    on: ["brand-mark-surface"],
    where: "iniciais do AppBrand",
  },
  {
    text: "sidebar-brand-mark",
    on: ["sidebar-brand-mark-surface"],
    where: "iniciais do AppBrand na barra lateral",
  },
  { text: "secondary-foreground", on: ["secondary"], where: "botão secondary" },
  { text: "accent-foreground", on: ["accent"], where: "item de menu em foco" },
  ...["background", "card", "popover"].map((surface) => ({
    text: "primary",
    on: [surface],
    where: "texto na cor primária (link, aba escolhida)",
  })),
  {
    text: "brand-outline-foreground",
    on: ["background"],
    where: "link com o mouse em cima (AppButton link)",
  },
  // Botão outline no escuro: fundo com a cor da borda do campo.
  {
    text: "foreground",
    on: ["background", "input/30"],
    themes: ["dark"],
    where: "botão outline",
  },
  {
    text: "foreground",
    on: ["background", "input/50"],
    themes: ["dark"],
    where: "botão outline com o mouse em cima",
  },
  // Cores de situação.
  ...STATUS.flatMap((status) =>
    ["background", "card", "popover", "canvas"].map((surface) => ({
      text: status,
      on: [surface],
      where:
        status === "destructive"
          ? "mensagem de erro do campo"
          : `texto de ${status}`,
    }))
  ),
  ...STATUS.map((status) => ({
    text: status,
    on: [mixOklab(status, 10, "popover")],
    where: "aviso (toast)",
  })),
  {
    text: "success",
    on: ["card", "success/10"],
    where: "selo de situação (users-status-badge)",
  },
  {
    text: "success",
    on: ["background", "success/10"],
    where: "selo de situação",
  },
  {
    text: "destructive/90",
    on: ["card"],
    where: "descrição do alerta destructive (alert.tsx)",
  },
  // O botão e o selo destructive: texto na cor cheia sobre o fundo translúcido.
  ...Object.entries(DESTRUCTIVE_TINTS).flatMap(([theme, tints]) =>
    DESTRUCTIVE_SURFACES.flatMap((surface) =>
      tints.map((tint, index) => ({
        text: "destructive",
        on: [...surface, tint],
        themes: [theme],
        where: `botão destructive${index ? " com o mouse em cima" : ""}`,
      }))
    )
  ),
  // As páginas do login são sempre escuras: o formulário fica
  // sobre o shell, e as mensagens têm fundo de 5% da cor da situação.
  {
    text: "foreground",
    on: ["shell"],
    themes: ["dark"],
    where: "texto do login",
  },
  {
    text: "muted-foreground",
    on: ["shell"],
    themes: ["dark"],
    where: "texto secundário do login",
  },
  ...STATUS.map((status) => ({
    text: status,
    on: ["shell", `${status}/5`],
    themes: ["dark"],
    where: "mensagem do login (login-message.tsx)",
  })),
  // Barra lateral.
  {
    text: "sidebar-foreground",
    on: ["sidebar"],
    where: "item do menu lateral",
  },
  {
    text: "sidebar-foreground/70",
    on: ["sidebar"],
    where: "título de grupo e e-mail no menu lateral",
  },
  {
    text: "sidebar-accent-foreground",
    on: ["sidebar-accent"],
    where: "item ativo do menu lateral",
  },
  {
    text: "sidebar-accent-foreground/70",
    on: ["sidebar-accent"],
    where: "e-mail no menu da conta com o mouse em cima",
  },
  {
    text: "sidebar-primary-foreground",
    on: ["sidebar-primary"],
    where: "cor primária da barra lateral",
  },
  // Borda do campo (WCAG 1.4.11).
  ...["background", "card", "popover"].map((surface) => ({
    text: "input",
    on: [surface],
    min: NON_TEXT,
    where: "borda do campo",
  })),
  {
    text: "input",
    on: ["shell"],
    min: NON_TEXT,
    themes: ["dark"],
    where: "borda do campo no login",
  },
]

export class ContrastFileError extends Error {}

// Cor: { rgb: [r, g, b] em sRGB de 0 a 1, alpha: 0 a 1 }.

const clamp = (value) => Math.min(1, Math.max(0, value))
const toLinear = (channel) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
const fromLinear = (channel) =>
  channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055

function oklabToRgb([l, a, b]) {
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ].map((channel) => clamp(fromLinear(clamp(channel))))
}

function rgbToOklab(rgb) {
  const [r, g, b] = rgb.map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

const number = (text, percentOf = 1) =>
  text.endsWith("%")
    ? (Number.parseFloat(text) / 100) * percentOf
    : Number.parseFloat(text)

function parseAlpha(text) {
  return text === undefined ? 1 : clamp(number(text))
}

/** Lê uma cor literal; devolve null quando o formato não é conhecido. */
export function parseColor(value) {
  const text = value.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)
  if (hex) {
    const digits =
      hex[1].length <= 4 ? [...hex[1]].map((d) => d + d).join("") : hex[1]
    const channels = digits
      .match(/../g)
      .map((pair) => Number.parseInt(pair, 16) / 255)
    return { rgb: channels.slice(0, 3), alpha: channels[3] ?? 1 }
  }
  const fn = /^(oklch|rgba?)\(([^)]*)\)$/.exec(text)
  if (!fn) return null
  const [channels, alphaText] = fn[2].split("/").map((part) => part.trim())
  const parts = channels.split(/[\s,]+/).filter(Boolean)
  if (
    parts.length !== 3 ||
    parts.some(
      (part) => Number.isNaN(Number.parseFloat(part)) && part !== "none"
    )
  )
    return null
  const alpha = parseAlpha(alphaText)
  if (fn[1] === "oklch") {
    const lightness = number(parts[0])
    const chroma = parts[1] === "none" ? 0 : number(parts[1], 0.4)
    const hue =
      parts[2] === "none" ? 0 : (Number.parseFloat(parts[2]) * Math.PI) / 180
    return {
      rgb: oklabToRgb([
        lightness,
        chroma * Math.cos(hue),
        chroma * Math.sin(hue),
      ]),
      alpha,
    }
  }
  return { rgb: parts.map((part) => clamp(number(part, 255) / 255)), alpha }
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "")
}

function declarations(css, selector) {
  const block = new RegExp(`(?:^|[\\s}])${selector}\\s*\\{([^}]*)\\}`).exec(css)
  if (!block) return null
  const tokens = {}
  for (const [, name, value] of block[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g))
    tokens[name] = value.trim()
  return tokens
}

/**
 * Os tokens de cada tema, com o var() resolvido. O escuro herda do :root o que
 * não redefine, como no navegador, onde a classe dark fica no próprio <html>.
 */
export function readThemes(cssText) {
  const css = stripComments(cssText)
  const root = declarations(css, ":root")
  const dark = declarations(css, "\\.dark")
  if (!root)
    throw new ContrastFileError(
      "não achei o bloco :root { ... } com os tokens."
    )
  if (!dark)
    throw new ContrastFileError(
      "não achei o bloco .dark { ... } com os tokens."
    )
  const raw = { light: root, dark: { ...root, ...dark } }
  return Object.fromEntries(
    Object.entries(raw).map(([theme, tokens]) => [
      theme,
      (name) => resolveToken(tokens, name, theme, []),
    ])
  )
}

function resolveToken(tokens, name, theme, chain) {
  const value = tokens[name]
  if (value === undefined)
    throw new ContrastFileError(
      `o token --${name} não existe no tema ${THEMES[theme]}${chain.length ? ` (usado por --${chain.at(-1)})` : ""}.`
    )
  if (chain.includes(name))
    throw new ContrastFileError(`o token --${name} referencia a si mesmo.`)
  const reference = /^var\(\s*--([\w-]+)\s*\)$/.exec(value)
  if (reference)
    return resolveToken(tokens, reference[1], theme, [...chain, name])
  const color = parseColor(value)
  if (!color)
    throw new ContrastFileError(
      `o token --${name} do tema ${THEMES[theme]} tem uma cor que o script não lê: ${value}. Use hexadecimal, oklch() ou rgb().`
    )
  return color
}

/** Uma camada da lista: "token" ou "token/n" (transparência em %). */
function layerColor(theme, layer) {
  if (typeof layer === "object") {
    const top = rgbToOklab(theme(layer.mix).rgb)
    const base = rgbToOklab(theme(layer.base).rgb)
    const share = layer.percent / 100
    return {
      rgb: oklabToRgb(
        top.map((channel, i) => channel * share + base[i] * (1 - share))
      ),
      alpha: 1,
    }
  }
  const [name, percent] = layer.split("/")
  const color = theme(name)
  return {
    rgb: color.rgb,
    alpha: color.alpha * (percent === undefined ? 1 : Number(percent) / 100),
  }
}

/** Compõe a cor por cima, como o navegador: em sRGB, pela transparência. */
const over = (top, bottom) =>
  top.rgb.map((channel, i) => channel * top.alpha + bottom[i] * (1 - top.alpha))

function luminance(rgb) {
  const [r, g, b] = rgb.map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort(
    (a, b) => b - a
  )
  return (light + 0.05) / (dark + 0.05)
}

function measurePair(theme, pair) {
  // A camada de baixo é opaca; uma superfície translúcida (a borda do tema
  // escuro do shadcn) fica sobre preto, o pior caso para texto claro.
  let background = [0, 0, 0]
  for (const layer of pair.on)
    background = over(layerColor(theme, layer), background)
  const text = over(layerColor(theme, pair.text), background)
  return contrastRatio(text, background)
}

/** Mede cada par em cada tema; devolve uma linha por medida. */
export function checkContrast(cssText, pairs = PAIRS) {
  const themes = readThemes(cssText)
  return pairs.flatMap((pair) =>
    (pair.themes ?? Object.keys(THEMES)).map((theme) => {
      const ratio = measurePair(themes[theme], pair)
      const min = pair.min ?? TEXT
      return { ...pair, theme, ratio, min, ok: ratio >= min }
    })
  )
}

const decimal = (value) => value.toFixed(2).replace(".", ",")
const describeLayer = (layer) =>
  typeof layer === "object"
    ? `color-mix(${layer.mix} ${layer.percent}%, ${layer.base})`
    : layer

export function formatResult(result) {
  const on = result.on.map(describeLayer).join(" + ")
  return `${THEMES[result.theme].padEnd(6)} ${decimal(result.ratio).padStart(5)}:1 (mín. ${decimal(result.min)})  ${result.text} sobre ${on}: ${result.where}`
}

function main() {
  const { values } = parseArgs({
    options: {
      css: { type: "string", default: "src/styles.css" },
      all: { type: "boolean", default: false },
    },
  })
  const front = resolve(fileURLToPath(new URL("..", import.meta.url)))
  const file = resolve(front, values.css)
  let results
  try {
    results = checkContrast(readFileSync(file, "utf8"))
  } catch (error) {
    if (!(error instanceof ContrastFileError) && error.code !== "ENOENT")
      throw error
    console.error(
      `Contraste: ${error.code === "ENOENT" ? `não achei ${file}.` : error.message}`
    )
    process.exitCode = 2
    return
  }
  const failures = results.filter((result) => !result.ok)
  if (values.all)
    for (const result of results)
      console.log(`${result.ok ? "ok   " : "FALHA"}  ${formatResult(result)}`)
  if (failures.length === 0) {
    console.log(
      `Contraste: ${results.length} pares dos temas claro e escuro, todos no mínimo (DB-WEB-18).`
    )
    return
  }
  if (!values.all) {
    console.error("Contraste abaixo do mínimo (DB-WEB-18, WCAG 2.2 AA):")
    for (const failure of failures) console.error(`  ${formatResult(failure)}`)
  }
  console.error(
    `${failures.length} de ${results.length} pares abaixo do mínimo. Ajuste os tokens em src/styles.css; --all mostra todos os pares.`
  )
  process.exitCode = 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main()
