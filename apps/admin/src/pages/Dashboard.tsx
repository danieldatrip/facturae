import { CircleCheck, Package, ReceiptText, Users, WalletCards } from "lucide-react"

import poseWelcome from "@/assets/brand/pose-welcome.svg"
import { PageHead } from "@/components/PageHead"
import { Tag } from "@/components/ui/tag"
import { useCurrentAccount } from "@/lib/auth"

const upcoming = [
  {
    icon: Users,
    title: "Directorio",
    sub: "Tu base de clientes, validada contra el SAT",
  },
  {
    icon: Package,
    title: "Catalogo",
    sub: "Tus productos y servicios frecuentes",
  },
  {
    icon: ReceiptText,
    title: "Facturas",
    sub: "Timbra y consulta tu historial CFDI",
  },
  {
    icon: WalletCards,
    title: "Creditos",
    sub: "Tu paquete de timbres y tu plan",
  },
]

export function Dashboard() {
  const account = useCurrentAccount()
  const firstName = account.label.split(" ")[0]

  return (
    <div className="flex w-full flex-col gap-7">
      <PageHead
        title={
          <>
            Hola, <span className="italic-gold">{firstName}</span>
          </>
        }
        sub="Tu cuenta esta lista. Esto es lo que esta pasando en Facturae."
      />

      {/* card lead: emisor configurado */}
      <section className="relative overflow-hidden rounded-card bg-accent bg-texture-dots-accent p-7 shadow-active">
        <div className="max-w-[calc(100%-140px)]">
          <div className="flex items-center gap-2">
            <CircleCheck className="h-5 w-5 text-ink" aria-hidden="true" />
            <h2 className="font-serif text-[clamp(22px,2.4vw,28px)] font-medium leading-tight tracking-tight text-ink">
              Emisor configurado
            </h2>
          </div>
          <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-sunflower-900">
            Tu perfil fiscal quedo dado de alta y tu certificado esta listo para
            timbrar. Las siguientes funciones se iran encendiendo aqui conforme
            esten disponibles.
          </p>
          <div className="mt-4">
            <Tag variant="ok">Perfil fiscal activo</Tag>
          </div>
        </div>
        <img
          src={poseWelcome}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 right-6 h-[130px] w-[130px] object-contain object-bottom"
        />
      </section>

      {/* que sigue */}
      <section>
        <h3 className="mb-4 text-[11px] font-semibold uppercase tracking-[.09em] text-ink-muted">
          Muy pronto en tu panel
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {upcoming.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.title}
                className="flex items-center gap-3.5 rounded-card-sm bg-cream p-[17px]"
              >
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl bg-surface text-ink shadow-soft">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-ink">{item.title}</p>
                  <p className="mt-px truncate text-[12.5px] text-ink-muted">
                    {item.sub}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
