import type { ReactNode } from "react";
import { AppHeader } from "@/components/app/app-header";

/**
 * Layout of every logged-in page (route group "(app)", not part of the URL).
 *
 * It always renders {children}: a layout that swaps its children for a loading
 * or sign-in screen drops the pages below it from prerendering, and Next.js
 * cannot validate their instant navigation. So the auth guard (<RequireAuth>)
 * lives in each page instead.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
        {children}
      </main>
    </>
  );
}
