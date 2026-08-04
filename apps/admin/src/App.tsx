import { LoaderCircle } from "lucide-react"
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom"

import { Button } from "@/components/ui/button"
import { Layout } from "@/components/Layout"
import {
  AccountProvider,
  AuthProvider,
  RequireAuth,
  useAccount,
} from "@/lib/auth"
import { ClientForm } from "@/pages/ClientForm"
import { Clients } from "@/pages/Clients"
import { Dashboard } from "@/pages/Dashboard"
import { Onboarding } from "@/pages/Onboarding"
import { SignIn } from "@/pages/SignIn"
import { SignUp } from "@/pages/SignUp"

function AccountGate() {
  const location = useLocation()
  const { error, isLoading, reload, user } = useAccount()

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoaderCircle
          className="h-6 w-6 animate-spin text-emerald-600"
          aria-label="Cargando cuenta"
        />
      </main>
    )
  }

  if (error || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <section className="w-full max-w-md rounded-md border bg-white p-6">
          <h1 className="text-base font-semibold text-slate-950">
            No pudimos cargar tu cuenta
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {error ?? "Intenta de nuevo en unos momentos."}
          </p>
          <Button
            type="button"
            className="mt-5"
            onClick={() => void reload()}
          >
            Reintentar
          </Button>
        </section>
      </main>
    )
  }

  const isOnboardingRoute = location.pathname === "/onboarding"

  if (!user.onboarding_completed && !isOnboardingRoute) {
    return <Navigate to="/onboarding" replace />
  }

  if (user.onboarding_completed && isOnboardingRoute) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

function App() {
  return (
    <AuthProvider>
      <AccountProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/sign-in/*" element={<SignIn />} />
            <Route path="/sign-up/*" element={<SignUp />} />

            <Route
              element={
                <RequireAuth>
                  <AccountGate />
                </RequireAuth>
              }
            >
              <Route path="/onboarding" element={<Onboarding />} />

              <Route element={<Layout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/clients" element={<Clients />} />
                <Route path="/clients/new" element={<ClientForm />} />
                <Route path="/clients/:id/edit" element={<ClientForm />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AccountProvider>
    </AuthProvider>
  )
}

export default App
