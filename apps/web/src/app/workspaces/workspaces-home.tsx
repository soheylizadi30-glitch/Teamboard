"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/auth-provider";

// Placeholder until the workspaces list is built: proves the login flow end to end.
export function WorkspacesHome() {
  const { state, logout } = useAuth();
  const router = useRouter();

  async function onLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Workspaces</h1>
        <Button variant="outline" onClick={onLogout}>
          Log out
        </Button>
      </header>
      <p className="text-muted-foreground">
        Signed in as {state.user?.name} ({state.user?.email}).
      </p>
    </main>
  );
}
