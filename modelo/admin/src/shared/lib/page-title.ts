import { appConfig } from "@/config/app"

type TitledMatch = { staticData: { title?: string; crumb?: string } }

/* O título da tela aberta: o da rota mais funda que declara um. */
export function pageTitle(matches: TitledMatch[]) {
  return [...matches].reverse().find((match) => match.staticData.title)
    ?.staticData.title
}

/* O da aba do navegador, que diz a tela antes do produto. */
export function documentTitle(matches: TitledMatch[]) {
  const title = pageTitle(matches)
  return title ? `${title} · ${appConfig.name}` : appConfig.name
}
