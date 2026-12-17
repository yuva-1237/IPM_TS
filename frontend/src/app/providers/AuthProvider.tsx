import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  ACCESS_TOKEN_KEY,
  clearSessionStorage,
  REFRESH_TOKEN_KEY,
  USER_STORAGE_KEY,
} from "../../services/api";
import { authApi } from "../../services/endpoints";
import type { User } from "../../types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(localStorage.getItem(ACCESS_TOKEN_KEY))
  );

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      setUser(me);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me));
    } catch {
      clearSessionStorage();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setIsLoading(false);
    };
    window.addEventListener("janaseva:session-expired", onExpired);
    return () => window.removeEventListener("janaseva:session-expired", onExpired);
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const data = await authApi.login(email, password);
    localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
    localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    try {
      if (localStorage.getItem(ACCESS_TOKEN_KEY)) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      clearSessionStorage();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
