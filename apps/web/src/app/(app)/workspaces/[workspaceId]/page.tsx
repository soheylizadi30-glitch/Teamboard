import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/app/page-loading";
import { RequireAuth } from "@/components/auth/require-auth";
import { WorkspaceView } from "@/components/workspaces/workspace-view";

export const metadata: Metadata = { title: "Workspace · Teamboard" };

// The workspace id and the pathname are only known at request time, so the
// components that read them sit behind Suspense (required with Cache Components).
export default function WorkspacePage({ params }: PageProps<"/workspaces/[workspaceId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RequireAuth>
        <WorkspaceView params={params} />
      </RequireAuth>
    </Suspense>
  );
}
