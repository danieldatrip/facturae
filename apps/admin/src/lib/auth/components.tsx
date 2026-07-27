import {
  ClerkProvider,
  RedirectToSignIn,
  SignIn,
  SignUp,
  SignedIn,
  SignedOut,
  UserButton,
} from "@clerk/clerk-react"
import type { ReactNode } from "react"

type AuthProviderProps = {
  children: ReactNode
}

type RequireAuthProps = {
  children: ReactNode
}

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

export function AuthProvider({ children }: AuthProviderProps) {
  if (!clerkPublishableKey) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-slate-900">
        <div className="w-full max-w-md rounded-md border bg-white p-6 shadow-sm">
          <p className="text-sm font-medium">Falta VITE_CLERK_PUBLISHABLE_KEY.</p>
          <p className="mt-2 text-sm text-slate-600">
            Agrega la publishable key de Clerk en .env.local y reinicia Vite.
          </p>
        </div>
      </main>
    )
  }

  return (
    <ClerkProvider
      afterSignOutUrl="/sign-in"
      publishableKey={clerkPublishableKey}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
    >
      {children}
    </ClerkProvider>
  )
}

export function RequireAuth({ children }: RequireAuthProps) {
  return (
    <>
      <SignedIn>{children}</SignedIn>
      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </>
  )
}

export function SignInPanel() {
  return (
    <SignIn
      fallbackRedirectUrl="/dashboard"
      forceRedirectUrl="/dashboard"
      path="/sign-in"
      routing="path"
      signUpUrl="/sign-up"
    />
  )
}

export function SignUpPanel() {
  return (
    <SignUp
      fallbackRedirectUrl="/dashboard"
      forceRedirectUrl="/dashboard"
      path="/sign-up"
      routing="path"
      signInUrl="/sign-in"
    />
  )
}

export function AccountMenu() {
  return <UserButton afterSignOutUrl="/sign-in" />
}
