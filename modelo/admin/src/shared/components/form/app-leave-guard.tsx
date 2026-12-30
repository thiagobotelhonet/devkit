import { type AnyFormApi, useStore } from "@tanstack/react-form"
import { useBlocker, useRouter } from "@tanstack/react-router"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/components/ui/alert-dialog"

/* Verdadeiro enquanto algum valor difere do que o formulário abriu. Digitar e
   apagar de volta não é mudança: nada se perderia. */
export function useFormHasChanges(form: AnyFormApi) {
  return useStore(form.store, (state) => !state.isDefaultValue)
}

/* Pergunta antes de sair de uma página com alteração não salva (FRM-23): o
   Cancelar, o menu e o voltar do navegador passam por ela, e fechar a aba
   mostra o aviso do próprio navegador. Mudar só a busca (um filtro) fica na
   página e nunca pergunta. A navegação que segue um salvamento passa
   `ignoreBlocker`. Janela de cadastro não usa: fechar descarta (MOD-05). */
export function AppLeaveGuard({ when }: { when: boolean }) {
  /* Um formulário renderizado sozinho, como num teste, não tem router nem para
     onde sair: não há o que guardar. */
  const router = useRouter({ warn: false }) as ReturnType<
    typeof useRouter
  > | null
  if (!router) return null
  return <LeaveGuardDialog when={when} />
}

function LeaveGuardDialog({ when }: { when: boolean }) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname,
    enableBeforeUnload: when,
    disabled: !when,
    withResolver: true,
  })

  return (
    <AlertDialog
      open={blocker.status === "blocked"}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Descartar as alterações?</AlertDialogTitle>
          <AlertDialogDescription>
            O que foi preenchido e não foi salvo se perde ao sair desta tela.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">
            Continuar editando
          </AlertDialogCancel>
          <AlertDialogAction
            type="button"
            variant="destructive"
            onClick={() => blocker.proceed?.()}
          >
            Descartar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
