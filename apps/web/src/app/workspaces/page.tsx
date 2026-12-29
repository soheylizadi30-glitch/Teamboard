import type { Metadata } from "next";
import { RequireAuth } from "@/components/auth/require-auth";
import { WorkspacesHome } from "./workspaces-home";

export const metadata: Metadata = { title: "Workspaces · Teamboard" };

export default function WorkspacesPage() {
  return (
    <RequireAuth>
      <WorkspacesHome />
    </RequireAuth>
  );
}
