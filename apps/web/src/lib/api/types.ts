// Shapes of the NestJS API responses (see apps/api).

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Body of register, login and refresh. The refresh token is in an httpOnly cookie. */
export interface AuthResponse {
  user: User;
  accessToken: string;
}

export type Role = "OWNER" | "ADMIN" | "MEMBER";

/** A workspace as seen by the current user: includes their role in it. */
export interface Workspace {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  membershipId: string;
  role: Role;
  joinedAt: string;
  user: User;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

/** Error body produced by NestJS exceptions and the ValidationPipe. */
export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error?: string;
}
