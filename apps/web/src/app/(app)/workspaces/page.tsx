import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/app/page-loading";
import { RequireAuth } from "@/components/auth/require-auth";
import { CreateWorkspaceForm } from "@/components/workspaces/create-workspace-form";
import { WorkspaceList } from "@/components/workspaces/workspace-list";

export const metadata: Metadata = { title: "Workspaces · Teamboard" };

export default function WorkspacesPage() {
  return (
    // RequireAuth reads the pathname, so it renders behind Suspense.
    <Suspense fallback={<PageLoading />}>
      <RequireAuth>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Workspaces</h1>
          <p className="text-muted-foreground">
            Each workspace is a team with its own projects.
          </p>
        </div>
        <CreateWorkspaceForm />
        <WorkspaceList />
      </RequireAuth>
    </Suspense>
  );
}
