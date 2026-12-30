import { UserPlusIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/shared/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog"
import { useLinkUser } from "../api/users.mutations"
import { UsersLinkForm } from "./users-link-form"

/* Fechar descarta o que foi digitado (MOD-05), mas nunca durante a gravação. */
export function UsersLinkDialog() {
  const [open, setOpen] = useState(false)
  const link = useLinkUser()

  function changeOpen(next: boolean) {
    if (!next && link.isPending) return
    link.reset()
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={<Button />}>
        <UserPlusIcon />
        Vincular usuário
      </DialogTrigger>
      <DialogContent className="sm:max-w-md" showCloseButton={!link.isPending}>
        <DialogHeader>
          <DialogTitle>Vincular usuário</DialogTitle>
          <DialogDescription>
            Dê acesso ao Devkit Produto a uma conta que já existe no Keycloak.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <UsersLinkForm
            error={link.error}
            onCancel={() => changeOpen(false)}
            onSave={async (input) => {
              await link.mutateAsync(input)
              toast.success("Usuário vinculado.")
              link.reset()
              setOpen(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
