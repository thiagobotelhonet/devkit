import { LogOutIcon } from "lucide-react"
import { appConfig } from "@/config/app"
import { AppBrand } from "@/shared/components/app-brand"
import { Button } from "@/shared/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty"
import { useSignOut } from "../api/auth.mutations"

export function NoAccess() {
  const { signOut, isPending } = useSignOut()
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <AppBrand />
        </EmptyMedia>
        <EmptyTitle>
          <h1 className="text-xl font-semibold tracking-tight">
            Sem acesso ao {appConfig.name}
          </h1>
        </EmptyTitle>
        <EmptyDescription>
          Sua conta entrou, mas não tem acesso ao {appConfig.name}. Se você já
          tinha acesso, ele pode ter sido retirado ou a conta, desativada. Fale
          com quem administra o sistema.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" disabled={isPending} onClick={signOut}>
          <LogOutIcon />
          Sair
        </Button>
      </EmptyContent>
    </Empty>
  )
}
