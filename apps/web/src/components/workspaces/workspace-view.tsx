"use client";

import Link from "next/link";
import { use } from "react";
import { QueryError } from "@/components/app/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import type { Role } from "@/lib/api/types";
import {
  useProjects,
  useWorkspace,
  useWorkspaceMembers,
} from "@/lib/queries/workspaces";
import { hasAtLeastRole } from "@/lib/roles";
import { CreateProjectForm } from "./create-project-form";
import { RoleBadge } from "./role-badge";

export function WorkspaceView({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = use(params);
  const workspace = useWorkspace(workspaceId);

  if (workspace.isPending) {
    return <Skeleton className="h-10 w-64" />;
  }
  if (workspace.isError) {
    // The API answers 404 both for a missing workspace and for one the user
    // is not a member of, so the page cannot tell them apart either.
    if (workspace.error instanceof ApiError && workspace.error.status === 404) {
      return (
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">Workspace not found</h1>
          <p className="text-muted-foreground">
            It does not exist, or you are not a member.{" "}
            <Link href="/workspaces" className="underline underline-offset-4">
              Back to your workspaces
            </Link>
          </p>
        </div>
      );
    }
    return <QueryError error={workspace.error} />;
  }

  const { name, role } = workspace.data;
  return (
    <>
      <div className="flex flex-col gap-2">
        <Link href="/workspaces" className="text-sm text-muted-foreground hover:underline">
          ← Workspaces
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <RoleBadge role={role} />
        </div>
      </div>
      <div className="grid gap-8 md:grid-cols-[2fr_1fr]">
        <ProjectsSection workspaceId={workspaceId} role={role} />
        <MembersSection workspaceId={workspaceId} />
      </div>
    </>
  );
}

function ProjectsSection({ workspaceId, role }: { workspaceId: string; role: Role }) {
  const { data: projects, isPending, isError, error } = useProjects(workspaceId);
  // Hidden for MEMBERs because the API would answer 403; not a security check.
  const canCreate = hasAtLeastRole(role, "ADMIN");

  return (
    <section aria-labelledby="projects-heading" className="flex flex-col gap-4">
      <h2 id="projects-heading" className="text-lg font-semibold">
        Projects
      </h2>
      {isPending && <Skeleton className="h-16" />}
      {isError && <QueryError error={error} />}
      {projects && projects.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">
          No projects yet.{canCreate ? " Create the first one below." : ""}
        </p>
      )}
      {projects && projects.length > 0 && (
        <ul className="flex flex-col gap-2">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="block rounded-lg border p-4 transition-colors hover:bg-muted"
              >
                <span className="font-medium">{project.name}</span>
                {project.description && (
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {project.description}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {canCreate && <CreateProjectForm workspaceId={workspaceId} />}
    </section>
  );
}

function MembersSection({ workspaceId }: { workspaceId: string }) {
  const { data: members, isPending, isError, error } = useWorkspaceMembers(workspaceId);

  return (
    <section aria-labelledby="members-heading" className="flex flex-col gap-4">
      <h2 id="members-heading" className="text-lg font-semibold">
        Members
      </h2>
      {isPending && <Skeleton className="h-16" />}
      {isError && <QueryError error={error} />}
      {members && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {members.map(({ membershipId, role, user }) => (
            <li key={membershipId} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <RoleBadge role={role} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
