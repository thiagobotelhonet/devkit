import { cn } from "cn"
import { Button } from "@/shared/components/ui/button"

type ButtonProps = React.ComponentProps<typeof Button>
type ShadcnButtonVariant = NonNullable<ButtonProps["variant"]>

/**
 * Variantes do sistema sobre o botão do shadcn, usadas também pelo tema de
 * login.
 */
const systemVariants = {
  /** A ação principal com a cor da marca. */
  brand: {
    buttonVariant: "default",
    className: "bg-brand text-brand-foreground hover:bg-brand-hover",
  },
  /**
   * Sublinhado e na cor do texto secundário, com a marca respondendo ao passar
   * o mouse e ao foco: o sublinhado diz que é clicável, inclusive no toque e
   * sem cor.
   */
  link: {
    buttonVariant: "link",
    className:
      "font-normal text-muted-foreground underline hover:text-brand-outline-foreground focus-visible:text-brand-outline-foreground",
  },
} satisfies Record<
  string,
  { buttonVariant: ShadcnButtonVariant; className: string }
>

type SystemVariant = keyof typeof systemVariants

export type AppButtonVariant = ShadcnButtonVariant | SystemVariant

function isSystemVariant(variant: AppButtonVariant): variant is SystemVariant {
  return Object.hasOwn(systemVariants, variant)
}

export function AppButton({
  variant = "default",
  className,
  ...props
}: Omit<ButtonProps, "variant"> & { variant?: AppButtonVariant }) {
  if (isSystemVariant(variant)) {
    const systemVariant = systemVariants[variant]
    return (
      <Button
        variant={systemVariant.buttonVariant}
        className={cn(systemVariant.className, className)}
        {...props}
      />
    )
  }

  return <Button variant={variant} className={className} {...props} />
}
