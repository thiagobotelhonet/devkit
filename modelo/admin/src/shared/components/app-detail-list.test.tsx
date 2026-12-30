import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { AppActiveBadge } from "./app-active-badge"
import { AppDetailList } from "./app-detail-list"

it("liga cada nome ao valor, e o vazio vira um traço, mas zero não", () => {
  render(
    <AppDetailList
      items={[
        { label: "Nome", value: "Padaria Central" },
        { label: "Situação", value: <AppActiveBadge active feminine /> },
        { label: "Observação", value: "" },
        { label: "Contato", value: null },
        { label: "Pedidos", value: 0 },
      ]}
    />
  )

  const detail = (label: string) =>
    screen.getByText(label, { selector: "dt" }).nextElementSibling
  expect(detail("Nome")).toHaveTextContent("Padaria Central")
  expect(detail("Situação")).toHaveTextContent("Ativa")
  expect(detail("Observação")).toHaveTextContent("—")
  expect(detail("Contato")).toHaveTextContent("—")
  expect(detail("Pedidos")).toHaveTextContent("0")
})
