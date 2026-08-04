import { useState } from "react"
import { NavLink, Outlet } from "react-router-dom"
import {
  Bell,
  CircleHelp,
  Gauge,
  Package,
  PanelLeft,
  ReceiptText,
  Settings,
  Users,
  WalletCards,
} from "lucide-react"

import { AccountMenu } from "@/lib/auth"
import { cn } from "@/lib/utils"

const navItems = [
  { href: "/dashboard", icon: Gauge, label: "Inicio", enabled: true },
  { href: "/clients", icon: Users, label: "Directorio", enabled: false },
  { href: "/catalog", icon: Package, label: "Catalogo", enabled: false },
  { href: "/invoices", icon: ReceiptText, label: "Facturas", enabled: false },
  { href: "/credits", icon: WalletCards, label: "Creditos", enabled: false },
]

const sideLinks = [
  { icon: Settings, label: "Configuracion" },
  { icon: CircleHelp, label: "Ayuda" },
]

export function Layout() {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-shell bg-texture-dots text-ink">
      {/* topbar */}
      <header className="flex h-[50px] shrink-0 items-center justify-between pl-[18px] pr-5">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          title="Barra lateral"
          className="grid h-[38px] w-[38px] place-items-center rounded-[11px] text-ink-2 transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <PanelLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Notificaciones"
            className="grid h-[38px] w-[38px] place-items-center rounded-[11px] text-ink-2 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="ml-1">
            <AccountMenu />
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* sidebar */}
        <aside
          className={cn(
            "flex shrink-0 flex-col pb-4 pt-0.5 transition-all duration-300",
            collapsed ? "w-[78px] px-3" : "w-[266px] pl-[18px] pr-4",
          )}
        >
          <div
            className={cn(
              "flex items-center gap-2.5 pb-[18px] pt-1.5",
              collapsed ? "justify-center px-0" : "px-2",
            )}
          >
            {collapsed ? (
              <span className="grid h-11 w-11 place-items-center font-serif text-[25px] font-medium tracking-tight">
                F
              </span>
            ) : (
              <span className="font-serif text-[25px] font-medium tracking-tight">
                Facturae
              </span>
            )}
          </div>

          <nav className="flex flex-col gap-[3px]" aria-label="Principal">
            {navItems.map((item) => {
              const Icon = item.icon

              if (!item.enabled) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    disabled
                    title="Disponible pronto"
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-[13px] py-[9px] text-left text-[14.5px] font-medium text-ink-muted",
                      collapsed && "justify-center gap-0 px-0 py-[11px]",
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                )
              }

              return (
                <NavLink
                  key={item.href}
                  to={item.href}
                  title={item.label}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-xl px-[13px] py-[9px] text-[14.5px] font-medium transition-all",
                      collapsed && "justify-center gap-0 px-0 py-[11px]",
                      isActive
                        ? "bg-surface text-ink shadow-active"
                        : "text-ink-2 hover:bg-ink/5 hover:text-ink",
                    )
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              )
            })}
          </nav>

          <div className="min-h-[14px] flex-1" />

          {/* tarjeta de plan — se conecta en la fase de creditos */}
          {!collapsed && (
            <div className="mb-3.5 rounded-card-sm border border-sunflower-200 bg-gradient-to-b from-sunflower-50 to-sunflower-100 p-4">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="whitespace-nowrap text-[13.5px] font-semibold">
                  Tus creditos
                </span>
                <span className="font-serif text-sm font-medium text-sunflower-600">
                  Pronto
                </span>
              </div>
              <p className="text-xs leading-[1.45] text-ink-2">
                Aqui veras cuantas facturas te quedan y podras pasarte a{" "}
                <span className="italic-gold">Sin Drama</span>.
              </p>
            </div>
          )}

          <div
            className={cn(
              "flex flex-col gap-px border-t border-rule-2 pt-1",
              collapsed && "items-center",
            )}
          >
            {sideLinks.map((link) => {
              const Icon = link.icon
              return (
                <button
                  key={link.label}
                  type="button"
                  disabled
                  title="Disponible pronto"
                  className={cn(
                    "flex w-full items-center gap-3 rounded-[11px] px-[13px] py-[9px] text-left text-[13.5px] font-medium text-ink-muted",
                    collapsed && "justify-center gap-0 px-0 py-[11px]",
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {!collapsed && <span>{link.label}</span>}
                </button>
              )
            })}
          </div>
        </aside>

        {/* panel principal */}
        <main className="relative mb-3 mr-3 flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-rule bg-surface shadow-panel">
          <div className="scroll-warm flex-1 overflow-y-auto px-[clamp(30px,5vw,72px)] pb-16 pt-10">
            <div className="mx-auto max-w-[1060px]">
              <Outlet />
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
