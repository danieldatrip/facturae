import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type StatCardProps = {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  sub?: ReactNode
  /** Variante destacada: fondo accent con textura de puntos */
  lead?: boolean
  className?: string
}

/**
 * Card de estadistica del design system Facturae: etiqueta uppercase,
 * numero grande en Fraunces y linea de contexto.
 */
export function StatCard({ label, value, unit, sub, lead, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "rounded-card p-[22px]",
        lead
          ? "bg-accent bg-texture-dots-accent shadow-active"
          : "border border-rule-2 bg-cream shadow-card",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.09em]",
          lead ? "text-sunflower-800" : "text-ink-muted",
        )}
      >
        {label}
      </div>
      <div className="mt-2 font-serif text-[clamp(38px,4.4vw,52px)] font-medium leading-none tracking-tight text-ink">
        {value}
        {unit && (
          <small className="ml-1.5 text-[.42em] font-medium tracking-normal text-ink-2">
            {unit}
          </small>
        )}
      </div>
      {sub && (
        <p
          className={cn(
            "mt-2 text-[13px]",
            lead ? "text-sunflower-900" : "text-ink-2",
          )}
        >
          {sub}
        </p>
      )}
    </div>
  )
}
