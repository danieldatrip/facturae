import { SignInPanel } from "@/lib/auth"

export function SignIn() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <SignInPanel />
    </main>
  )
}