import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isRejected, setAccessToken, setAuthFailureHandler, type SessionUser } from "@/api/client";
import * as authApi from "@/api/auth";

const USER_KEY = "yeogi.sessionUser.v1";

type AuthState = {
  user: SessionUser | null;
  /** 앱을 켜고 세션을 확인하는 중 */
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const remember = useCallback(async (next: SessionUser | null) => {
    setUser(next);
    if (next) await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
    else await AsyncStorage.removeItem(USER_KEY);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      // 먼저 지난번 사용자로 화면을 띄우고, 서버에서 세션을 확인한다
      const saved = await AsyncStorage.getItem(USER_KEY).catch(() => null);
      if (saved && alive) {
        try {
          setUser(JSON.parse(saved));
        } catch {
          /* 깨진 값은 무시 */
        }
      }
      try {
        const fresh = await authApi.restoreSession();
        if (alive) await remember(fresh);
      } catch (error) {
        // 서버가 세션을 거절했을 때만 로그아웃. 인터넷이 없으면 지난 사용자 그대로
        if (alive && isRejected(error)) await remember(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [remember]);

  useEffect(() => {
    setAuthFailureHandler(() => {
      void remember(null);
    });
    return () => setAuthFailureHandler(null);
  }, [remember]);

  const login = useCallback(
    async (email: string, password: string) => {
      const next = await authApi.login(email.trim(), password);
      await remember(next);
    },
    [remember],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      setAccessToken(null);
    }
    await remember(null);
  }, [remember]);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
