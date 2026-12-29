/** Where users land after logging in when no (valid) destination was given. */
export const DEFAULT_AFTER_LOGIN = "/workspaces";

/**
 * Returns `next` only if it is a path on this site, otherwise the default.
 *
 * `/login?next=...` comes from the URL, so anyone can craft it. Without this
 * check, a phishing link like `/login?next=https://evil.example` would send the
 * user to another site right after a real login (an "open redirect").
 * `//evil.example` and `/\evil.example` are rejected too: browsers treat them
 * as links to another host.
 */
export function safeRedirectPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return DEFAULT_AFTER_LOGIN;
  }
  return next;
}
