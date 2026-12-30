import { Badge } from "@/components/ui/badge";
import type { Role } from "@/lib/api/types";
import { ROLE_LABEL } from "@/lib/roles";

const VARIANT = { OWNER: "default", ADMIN: "secondary", MEMBER: "outline" } as const;

export function RoleBadge({ role }: { role: Role }) {
  return <Badge variant={VARIANT[role]}>{ROLE_LABEL[role]}</Badge>;
}
