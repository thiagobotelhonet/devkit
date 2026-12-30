import { render } from "@testing-library/react"
import { expect, it } from "vitest"
import { AppActiveBadge } from "./app-active-badge"

it.each([
  [true, false, "Ativo"],
  [false, false, "Inativo"],
  [true, true, "Ativa"],
  [false, true, "Inativa"],
])("ativo %s, feminino %s: %s, com ícone", (active, feminine, text) => {
  const { container } = render(
    <AppActiveBadge active={active} feminine={feminine} />
  )

  expect(container).toHaveTextContent(new RegExp(`^${text}$`))
  expect(container.querySelector("svg")).toBeInTheDocument()
})
