"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, refreshAccessToken } from "@/lib/api";
import { LangCode } from "@/lib/i18n";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  preferred_language: string;
  is_email_verified: boolean;
  mfa_enabled: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  language: LangCode;
  enable3D: boolean;
  setLanguage: (lang: LangCode) => void;
  setEnable3D: (enabled: boolean) => void;
  loginWithTokens: (accessToken: string, user: UserProfile) => void;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguageState] = useState<LangCode>("en");
  const [enable3D, setEnable3DState] = useState<boolean>(true);

  useEffect(() => {
    const handleTokenRefresh = (event: Event) => {
      const refreshedToken = (event as CustomEvent<string>).detail;
      if (refreshedToken) setToken(refreshedToken);
    };
    const handleSessionExpired = () => {
      localStorage.removeItem("vajra_access_token");
      setToken(null);
      setUser(null);
    };

    window.addEventListener("vajra:token-refreshed", handleTokenRefresh);
    window.addEventListener("vajra:session-expired", handleSessionExpired);
    return () => {
      window.removeEventListener("vajra:token-refreshed", handleTokenRefresh);
      window.removeEventListener("vajra:session-expired", handleSessionExpired);
    };
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem("vajra_access_token");
    const storedLang = localStorage.getItem("vajra_lang") as LangCode | null;
    const stored3D = localStorage.getItem("vajra_3d");

    if (storedLang && ["en", "hi", "bn"].includes(storedLang)) {
      setLanguageState(storedLang);
    }
    if (stored3D === "false") {
      setEnable3DState(false);
    }

    const restoreSession = async () => {
      try {
        const accessToken = storedToken || await refreshAccessToken();
        if (!accessToken) return;
        setToken(accessToken);
        const profile = await apiRequest<UserProfile>("/api/v1/auth/me", {}, accessToken);
        setUser(profile);
      } catch {
        if (storedToken) {
          localStorage.removeItem("vajra_access_token");
        }
        setToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    void restoreSession();
  }, []);

  const setLanguage = (lang: LangCode) => {
    setLanguageState(lang);
    if (typeof window !== "undefined") localStorage.setItem("vajra_lang", lang);
  };

  const setEnable3D = (enabled: boolean) => {
    setEnable3DState(enabled);
    if (typeof window !== "undefined") localStorage.setItem("vajra_3d", String(enabled));
  };

  const loginWithTokens = (accessToken: string, profile: UserProfile) => {
    setToken(accessToken);
    setUser(profile);
    if (typeof window !== "undefined") {
      localStorage.setItem("vajra_access_token", accessToken);
    }
  };

  const refreshProfile = async () => {
    if (!token) return;
    const profile = await apiRequest<UserProfile>("/api/v1/auth/me", {}, token);
    setUser(profile);
  };

  const logout = async () => {
    try {
      if (token) {
        await apiRequest("/api/v1/auth/logout", { method: "POST" }, token);
      }
    } catch {
      // ignore network error on local logout cleanup
    }
    if (typeof window !== "undefined") localStorage.removeItem("vajra_access_token");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        language,
        enable3D,
        setLanguage,
        setEnable3D,
        loginWithTokens,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
