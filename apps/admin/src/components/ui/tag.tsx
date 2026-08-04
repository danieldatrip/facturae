import type { ReactNode } from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const tagVariants = cva(
  "inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold tracking-[.01em]",
  {
    variants: {
      variant: {
        /** Verde WhatsApp: timbrada / entregada / ok */
        ok: "bg-wa/10 text-[#0f7a3b]",
        /** Neutro calido: cancelada / inactiva */
        cancel: "bg-[#f1e7d0] text-sunflower-700",
        /** Dorado suave: etiquetas informativas */
        soft: "border border-sunflower-200 bg-sunflower-100 text-sunflower-700",
        /** Ambar: pendiente / requiere atencion */
        alert: "bg-[#f6e0c4] text-[#9a5a07]",
      },
    },
    defaultVariants: {
      variant: "soft",
    },
  },
)

type TagProps = {
  children: ReactNode
  className?: string
} & VariantProps<typeof tagVariants>

/** Pill de estado del design system Facturae (tags de facturas, clientes, etc.). */
export function Tag({ children, variant, className }: TagProps) {
  return <span className={cn(tagVariants({ variant }), className)}>{children}</span>
}

export { tagVariants }
