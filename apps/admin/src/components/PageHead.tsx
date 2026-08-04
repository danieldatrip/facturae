import type { ReactNode } from "react"

type PageHeadProps = {
  title: ReactNode
  sub?: ReactNode
  children?: ReactNode
}

/**
 * Encabezado de pagina del design system Facturae:
 * titulo grande en Fraunces + subtitulo + acciones a la derecha.
 */
export function PageHead({ title, sub, children }: PageHeadProps) {
  return (
    <div className="mb-2 flex items-start justify-between gap-6">
      <div>
        <h1 className="font-serif text-[clamp(30px,3.4vw,40px)] font-medium leading-[1.05] tracking-tight">
          {title}
        </h1>
        {sub && (
          <p className="mt-[7px] max-w-[52ch] text-[14.5px] text-ink-2">{sub}</p>
        )}
      </div>
      {children && (
        <div className="flex shrink-0 items-center gap-2.5">{children}</div>
      )}
    </div>
  )
}
