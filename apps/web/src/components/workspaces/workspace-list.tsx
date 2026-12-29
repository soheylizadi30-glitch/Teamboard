"use client";

import Link from "next/link";
import { QueryError } from "@/components/app/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspaces } from "@/lib/queries/workspaces";
import { RoleBadge } from "./role-badge";

export function WorkspaceList() {
  const { data: workspaces, isPending, isError, error } = useWorkspaces();

  if (isPending) {
    return (
      <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }
  if (isError) {
    return <QueryError error={error} />;
  }
  if (workspaces.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
        You are not in any workspace yet. Create one to get started.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {workspaces.map((workspace) => (
        <li key={workspace.id}>
          <Link
            href={`/workspaces/${workspace.id}`}
            className="flex items-center justify-between gap-3 rounded-lg border p-4 transition-colors hover:bg-muted"
          >
            <span className="truncate font-medium">{workspace.name}</span>
            <RoleBadge role={workspace.role} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
