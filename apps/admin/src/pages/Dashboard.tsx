import { CircleCheck } from "lucide-react"

import { useCurrentAccount } from "@/lib/auth"

export function Dashboard() {
  const account = useCurrentAccount()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <section className="border-b border-slate-200 pb-6">
        <h1 className="text-2xl font-semibold text-slate-950">Inicio</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sesion activa para {account.label}.
        </p>
      </section>

      <section className="flex items-start gap-3">
        <CircleCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-sm font-semibold text-slate-950">
            Emisor configurado
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Tu cuenta esta lista para continuar con las siguientes funciones.
          </p>
        </div>
      </section>
    </div>
  )
}