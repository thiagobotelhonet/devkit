import { LogOutIcon } from "lucide-react"
import { serverFailureMessage } from "@/shared/api/client"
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

/* A saída falhou no Keycloak e a sessão continua; "Tentar de novo" repete a saída inteira (RN-AUT-29). */
export function SignOutFailed() {
  const { signOut, isPending } = useSignOut()
  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia>
          <AppBrand />
        </EmptyMedia>
        <EmptyTitle>
          <h1 className="text-xl font-semibold tracking-tight">
            Não foi possível sair
          </h1>
        </EmptyTitle>
        <EmptyDescription>{serverFailureMessage.action}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button disabled={isPending} onClick={signOut}>
          <LogOutIcon />
          Tentar de novo
        </Button>
      </EmptyContent>
    </Empty>
  )
}
