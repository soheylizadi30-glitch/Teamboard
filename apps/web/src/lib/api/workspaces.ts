import "client-only";
import { apiFetch } from "./client";
import type { Project, Workspace, WorkspaceMember } from "./types";

export function listWorkspaces(): Promise<Workspace[]> {
  return apiFetch<Workspace[]>("/workspaces");
}

export function createWorkspace(input: { name: string }): Promise<Workspace> {
  return apiFetch<Workspace>("/workspaces", { method: "POST", body: input });
}

export function getWorkspace(workspaceId: string): Promise<Workspace> {
  return apiFetch<Workspace>(`/workspaces/${encodeURIComponent(workspaceId)}`);
}

export function listMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  return apiFetch<WorkspaceMember[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members`,
  );
}

export function listProjects(workspaceId: string): Promise<Project[]> {
  return apiFetch<Project[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/projects`,
  );
}

export function createProject(
  workspaceId: string,
  input: { name: string; description?: string },
): Promise<Project> {
  return apiFetch<Project>(
    `/workspaces/${encodeURIComponent(workspaceId)}/projects`,
    { method: "POST", body: input },
  );
}
