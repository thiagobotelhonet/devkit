import {
  type ErrorComponentProps,
  Link,
  useRouter,
} from "@tanstack/react-router"
import {
  CircleAlertIcon,
  HouseIcon,
  RotateCwIcon,
  SearchXIcon,
} from "lucide-react"
import { errorMessage } from "@/shared/api/client"
import { Button, buttonVariants } from "@/shared/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty"

function HomeLink({ variant }: { variant: "default" | "outline" }) {
  return (
    <Link to="/" className={buttonVariants({ variant })}>
      <HouseIcon />
      Ir para o início
    </Link>
  )
}

/* A falha do servidor não culpa a conexão da pessoa (RN-AUT-32); sem rede, fala da conexão. */
export function ErrorPage({ error }: Pick<ErrorComponentProps, "error">) {
  const router = useRouter()
  return (
    <main className="flex min-h-svh bg-canvas">
      <Empty role="alert">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CircleAlertIcon />
          </EmptyMedia>
          <EmptyTitle>
            <h1 className="text-xl font-semibold tracking-tight">
              Não foi possível abrir esta página
            </h1>
          </EmptyTitle>
          <EmptyDescription>{errorMessage(error, "read")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button onClick={() => void router.invalidate()}>
            <RotateCwIcon />
            Tentar novamente
          </Button>
          <HomeLink variant="outline" />
        </EmptyContent>
      </Empty>
    </main>
  )
}

export function NotFoundPage() {
  return (
    <main className="flex min-h-svh bg-canvas">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchXIcon />
          </EmptyMedia>
          <EmptyTitle>
            <h1 className="text-xl font-semibold tracking-tight">
              Página não encontrada
            </h1>
          </EmptyTitle>
          <EmptyDescription>
            O endereço pode ter mudado ou a página não existe mais.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <HomeLink variant="default" />
        </EmptyContent>
      </Empty>
    </main>
  )
}
