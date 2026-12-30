import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react"
import { type Theme, useTheme } from "@/shared/components/theme-provider"
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/shared/components/ui/dropdown-menu"

const themes = {
  light: { label: "Claro", icon: <SunIcon /> },
  dark: { label: "Escuro", icon: <MoonIcon /> },
  system: { label: "Seguir o sistema", icon: <MonitorIcon /> },
} satisfies Record<Theme, { label: string; icon: React.ReactNode }>

function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && value in themes
}

export function ThemeSubmenu() {
  const { theme, setTheme } = useTheme()
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {themes[theme].icon}
        <span className="flex-1">Tema</span>
        <span className="text-muted-foreground text-xs">
          {themes[theme].label}
        </span>
      </DropdownMenuSubTrigger>
      {/* fixed, como o menu da conta em que ele abre (nav-user.tsx). */}
      <DropdownMenuSubContent positionMethod="fixed">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => {
            if (isTheme(value)) setTheme(value)
          }}
        >
          {Object.entries(themes).map(([value, { label, icon }]) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {icon}
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
