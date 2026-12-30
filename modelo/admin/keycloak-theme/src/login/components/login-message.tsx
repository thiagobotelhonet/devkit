import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Alert, AlertDescription } from "@/shared/components/ui/alert"
import type { KcContext } from "../KcContext"

type MessageType = NonNullable<KcContext["message"]>["type"]

export const messageStyles = {
  error: {
    Icon: CircleAlertIcon,
    className: "border-destructive/30 bg-destructive/5 text-destructive",
  },
  warning: {
    Icon: TriangleAlertIcon,
    className: "border-warning/30 bg-warning/5 text-warning",
  },
  info: {
    Icon: InfoIcon,
    className: "border-info/30 bg-info/5 text-info",
  },
  success: {
    Icon: CircleCheckIcon,
    className: "border-success/30 bg-success/5 text-success",
  },
} satisfies Record<MessageType, { Icon: typeof InfoIcon; className: string }>

/** A mensagem do Keycloak, com o texto já resolvido pela página. */
export function LoginMessage({
  type,
  text,
}: {
  type: MessageType
  text: string
}) {
  const { Icon, className } = messageStyles[type]

  return (
    <Alert className={className}>
      <Icon />
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  )
}
