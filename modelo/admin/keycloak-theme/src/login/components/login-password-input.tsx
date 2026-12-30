import { ArrowBigUpDashIcon, EyeIcon, EyeOffIcon } from "lucide-react"
import { type KeyboardEvent, useState } from "react"
import { FieldDescription } from "@/shared/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/shared/components/ui/input-group"
import type { I18n } from "../login.i18n"

type LoginPasswordInputProps = Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "type"
> & {
  id: string
  i18n: I18n
}

export function LoginPasswordInput({
  id,
  i18n,
  "aria-describedby": describedBy,
  ...props
}: LoginPasswordInputProps) {
  const { msgStr } = i18n
  const [isRevealed, setIsRevealed] = useState(false)
  const [isCapsLockOn, setIsCapsLockOn] = useState(false)
  const capsLockHintId = `${id}-caps-lock`

  function readCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setIsCapsLockOn(event.getModifierState("CapsLock"))
  }

  return (
    <>
      <InputGroup>
        <InputGroupInput
          {...props}
          id={id}
          type={isRevealed ? "text" : "password"}
          aria-describedby={
            [describedBy, isCapsLockOn && capsLockHintId]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onKeyDown={readCapsLock}
          onKeyUp={readCapsLock}
          onBlur={() => setIsCapsLockOn(false)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={msgStr(isRevealed ? "passwordHide" : "passwordShow")}
            aria-controls={id}
            onClick={() => setIsRevealed((revealed) => !revealed)}
          >
            {isRevealed ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {isCapsLockOn && (
        <FieldDescription
          id={capsLockHintId}
          className="flex items-center gap-1.5 text-warning"
        >
          <ArrowBigUpDashIcon className="size-4 shrink-0" />
          {msgStr("capsLockOn")}
        </FieldDescription>
      )}
    </>
  )
}
