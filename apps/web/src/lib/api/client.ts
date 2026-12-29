import "client-only";
import type { ApiErrorBody, AuthResponse } from "./types";

/*
 * Browser-side API client.
 *
 * - The access token lives in memory only (never in localStorage, which any
 *   injected script could read). It is lost on reload and restored by a
 *   silent refresh through the httpOnly cookie.
 * - "client-only" makes the build fail if this module is imported on the
 *   server, where module state would be shared by every user.
 * - Requests go to this app's own /api, which next.config.ts proxies to NestJS.
 */

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** Called when the session cannot be restored (refresh failed). */
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

/** An error response from the API, with the messages to show to the user. */
export class ApiError extends Error {
  readonly status: number;
  /** ValidationPipe returns a list; other errors a single message. */
  readonly messages: string[];

  constructor(status: number, messages: string[]) {
    super(messages[0] ?? `Request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.messages = messages;
  }
}

/**
 * The refresh currently in flight, shared by every caller.
 *
 * Refresh tokens are single-use and the API revokes the whole session when one
 * is reused. If five requests got a 401 at once and each refreshed on its own,
 * four of them would replay the same token and log the user out. So all callers
 * wait for this one promise instead.
 */
let refreshInFlight: Promise<AuthResponse | null> | null = null;

/** Exchanges the refresh cookie for a new access token. Resolves null if there is no valid session. */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshInFlight ??= (async () => {
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const session = (await res.json()) as AuthResponse;
      setAccessToken(session.accessToken);
      return session;
    } catch {
      // Network error: treat as "no session" rather than crashing the caller.
      setAccessToken(null);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON. */
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Calls the API at `/api${path}`. Adds the access token, and on a 401 refreshes
 * the session once and retries. Throws ApiError for error responses.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const res = await send(path, options);

  // Auth routes answer 401 for bad credentials or a dead refresh cookie:
  // refreshing would not help there (and could loop).
  if (res.status === 401 && !path.startsWith("/auth/")) {
    const session = await refreshSession();
    if (!session) {
      onSessionExpired?.();
      throw await toApiError(res);
    }
    return parse<T>(await send(path, options));
  }

  return parse<T>(res);
}

function send(path: string, { method = "GET", body, signal }: ApiRequestOptions) {
  const headers = new Headers();
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  return fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin", // the refresh cookie on /api/auth/*
    signal,
  });
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw await toApiError(res);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>;
    const message = body.message;
    const messages = Array.isArray(message)
      ? message
      : message
        ? [message]
        : [];
    return new ApiError(res.status, messages);
  } catch {
    return new ApiError(res.status, []);
  }
}
