"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as authApi from "@/lib/api/auth";
import { refreshSession, setSessionExpiredHandler } from "@/lib/api/client";
import type { User } from "@/lib/api/types";

type AuthState =
  | { status: "loading"; user: null }
  | { status: "authenticated"; user: User }
  | { status: "anonymous"; user: null };

interface AuthContextValue {
  state: AuthState;
  login: (input: authApi.LoginInput) => Promise<void>;
  register: (input: authApi.RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Knows who is logged in. On load it restores the session with a silent
 * refresh (the httpOnly cookie), so a reload does not log the user out even
 * though the access token only lives in memory.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });

  const becomeAnonymous = useCallback(() => {
    setState({ status: "anonymous", user: null });
    // Never show one user's cached data to the next one.
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    let cancelled = false;
    // In development React runs effects twice; both calls share the same
    // in-flight refresh, so the refresh token is still used only once.
    void refreshSession().then((session) => {
      if (cancelled) return;
      setState(
        session
          ? { status: "authenticated", user: session.user }
          : { status: "anonymous", user: null },
      );
    });

    // Any API call that cannot restore the session ends up here.
    setSessionExpiredHandler(becomeAnonymous);
    return () => {
      cancelled = true;
      setSessionExpiredHandler(null);
    };
  }, [becomeAnonymous]);

  const login = useCallback(async (input: authApi.LoginInput) => {
    const { user } = await authApi.login(input);
    setState({ status: "authenticated", user });
  }, []);

  const register = useCallback(async (input: authApi.RegisterInput) => {
    const { user } = await authApi.register(input);
    setState({ status: "authenticated", user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      becomeAnonymous();
    }
  }, [becomeAnonymous]);

  const value = useMemo(
    () => ({ state, login, register, logout }),
    [state, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}
