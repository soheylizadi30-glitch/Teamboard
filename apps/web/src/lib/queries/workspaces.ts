"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/lib/api/workspaces";

/**
 * Query keys in one place, from general to specific. Invalidating
 * ["workspaces"] refreshes everything below it.
 */
export const workspaceKeys = {
  all: ["workspaces"] as const,
  detail: (id: string) => ["workspaces", id] as const,
  members: (id: string) => ["workspaces", id, "members"] as const,
  projects: (id: string) => ["workspaces", id, "projects"] as const,
};

export function useWorkspaces() {
  return useQuery({ queryKey: workspaceKeys.all, queryFn: api.listWorkspaces });
}

export function useWorkspace(workspaceId: string) {
  return useQuery({
    queryKey: workspaceKeys.detail(workspaceId),
    queryFn: () => api.getWorkspace(workspaceId),
  });
}

export function useWorkspaceMembers(workspaceId: string) {
  return useQuery({
    queryKey: workspaceKeys.members(workspaceId),
    queryFn: () => api.listMembers(workspaceId),
  });
}

export function useProjects(workspaceId: string) {
  return useQuery({
    queryKey: workspaceKeys.projects(workspaceId),
    queryFn: () => api.listProjects(workspaceId),
  });
}

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createWorkspace,
    // Refetch the list so the new workspace (with the caller's OWNER role) appears.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all, exact: true }),
  });
}

export function useCreateProject(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description?: string }) =>
      api.createProject(workspaceId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workspaceKeys.projects(workspaceId) }),
  });
}
