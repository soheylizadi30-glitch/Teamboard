import "client-only";
import { apiFetch, setAccessToken } from "./client";
import type { AuthResponse, User } from "./types";

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const session = await apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: input,
  });
  setAccessToken(session.accessToken);
  return session;
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const session = await apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: input,
  });
  setAccessToken(session.accessToken);
  return session;
}

/** Ends the session on the server (revokes the refresh token) and forgets the access token. */
export async function logout(): Promise<void> {
  try {
    await apiFetch<void>("/auth/logout", { method: "POST" });
  } finally {
    setAccessToken(null);
  }
}

export function fetchMe(): Promise<User> {
  return apiFetch<User>("/auth/me");
}
