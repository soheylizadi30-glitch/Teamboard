"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth/auth-provider";

/**
 * Shows its children only to a logged-in user; sends anyone else to /login
 * and back here afterwards.
 *
 * This is a user-experience guard, not a security boundary: the API checks
 * the access token and the workspace role on every request.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (state.status === "anonymous") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [state.status, router, pathname]);

  if (state.status !== "authenticated") {
    return (
      <p className="p-8 text-center text-sm text-muted-foreground" aria-live="polite">
        Loading…
      </p>
    );
  }
  return children;
}
