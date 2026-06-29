import { NavLink, Outlet } from "react-router-dom"
import {
  FileText,
  Gauge,
  Package,
  ReceiptText,
  Users,
  WalletCards,
} from "lucide-react"

import { AccountMenu, useCurrentAccount } from "@/lib/auth"
import { cn } from "@/lib/utils"

const navItems = [
  { href: "/dashboard", icon: Gauge, label: "Inicio", enabled: true },
  { href: "/clients", icon: Users, label: "Clientes", enabled: false },
  { href: "/catalog", icon: Package, label: "Catalogo", enabled: false },
  { href: "/invoices", icon: ReceiptText, label: "Facturas", enabled: false },
  { href: "/credits", icon: WalletCards, label: "Creditos", enabled: false },
]

export function Layout() {
  const account = useCurrentAccount()

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r bg-white lg:flex lg:flex-col">
          <div className="border-b px-5 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-600 text-white">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-5">Facturae</p>
                <p className="text-xs text-slate-500">Panel admin</p>
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Principal">
            {navItems.map((item) => {
              const Icon = item.icon

              if (!item.enabled) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    disabled
                    className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm text-slate-400"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                )
              }

              return (
                <NavLink
                  key={item.href}
                  to={item.href}
                  className={({ isActive }) =>
                    cn(
                      "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
                    )
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              )
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
            <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-950">
                  {account.label}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {account.email ?? "Sesion activa"}
                </p>
              </div>
              <AccountMenu />
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}