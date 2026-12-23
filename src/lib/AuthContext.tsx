import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as authApi from "@/api/auth";
import { setSignedOutHandler, type Account } from "@/api/client";
import { openForReturn, takeVerifier, type ReturnParams } from "./authReturn";
import { clearCloudAudio } from "./cloudAudio";
import { clearCloudDocs, openCloudDocs } from "./cloudChoreo";

const USER_KEY = "yeogi.account.v1";

type AuthState = {
  /** 로그인한 대형 앱 계정. 로그인하지 않았으면 null (기기 대형은 그대로 쓸 수 있다) */
  user: Account | null;
  /** 지난번 로그인을 기기에서 읽었는지 */
  ready: boolean;
  /** 브라우저 창에서 로그인한다. 창을 그냥 닫았으면 false */
  signIn: (provider: authApi.Provider) => Promise<boolean>;
  /** 동아리 웹을 열어 동아리 계정과 연동한다. 창을 그냥 닫았으면 false */
  link: () => Promise<boolean>;
  unlink: () => Promise<void>;
  /** 브라우저 창에서 받아 온 것으로 로그인 · 연동을 마친다 */
  finishReturn: (params: ReturnParams) => Promise<void>;
  /** 계정을 새로 받는다: 다른 곳에서 연동하거나 풀었을 수 있다 */
  refreshAccount: () => Promise<void>;
  /** 이 기기에 남은 클라우드 대형까지 지운다 */
  logout: () => Promise<void>;
  /** 탈퇴: 클라우드의 내 대형까지 지운다 */
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

/**
 * 클라우드를 쓸 때만 필요한 로그인. 앱을 켤 때 서버를 부르지 않는다:
 * 지난번에 로그인한 사람만 기기에서 읽고, 세션은 클라우드를 처음 부를 때 서버가 이어 준다 (api/client.ts).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);

  /** 지금 로그인한 계정의 _id. 요청이 가는 사이 로그아웃했는지 볼 때 쓴다 */
  const current = useRef<string | null>(null);

  const remember = useCallback(async (next: Account | null) => {
    current.current = next?._id ?? null;
    setUser(next);
    if (next) await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
    else await AsyncStorage.removeItem(USER_KEY);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(USER_KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Account) : null;
        if (!saved?._id || current.current) return;
        current.current = saved._id;
        setUser(saved);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    // 로그인이 풀렸을 뿐이면 보내지 못한 변경이 남아 있을 수 있어, 기기의 사본은 지우지 않는다
    setSignedOutHandler(() => void remember(null));
    return () => setSignedOutHandler(null);
  }, [remember]);

  const finishReturn = useCallback(
    async ({ ticket, linkTicket, error }: ReturnParams) => {
      const verifier = await takeVerifier();
      if (error) throw new Error(error);
      // 이미 쓴 주소로 다시 열렸다
      if (!verifier) return;
      if (ticket) {
        const next = await authApi.exchange(ticket, verifier);
        openCloudDocs(next._id);
        await remember(next);
      } else if (linkTicket) await remember(await authApi.completeLink(linkTicket, verifier));
    },
    [remember],
  );

  const signIn = useCallback(
    async (provider: authApi.Provider) => {
      await authApi.wakeServer();
      const back = await openForReturn((ask) => authApi.signInUrl(provider, ask));
      if (back) await finishReturn(back);
      return Boolean(back);
    },
    [finishReturn],
  );

  const link = useCallback(async () => {
    const back = await openForReturn(authApi.linkUrl);
    if (back) await finishReturn(back);
    return Boolean(back);
  }, [finishReturn]);

  const refreshAccount = useCallback(async () => {
    const next = await authApi.fetchAccount();
    if (next._id === current.current) await remember(next);
  }, [remember]);

  const unlink = useCallback(async () => {
    await authApi.unlink();
    await refreshAccount();
  }, [refreshAccount]);

  const userId = user?._id;
  const forget = useCallback(async () => {
    if (userId) await clearCloudDocs(userId).catch(() => {});
    clearCloudAudio();
  }, [userId]);

  const logout = useCallback(async () => {
    // 기기부터 지운다: 서버가 느리거나 연결이 끊겨 알리지 못해도 이 기기에서는 로그아웃된다
    await forget();
    await authApi.logout().catch(() => {});
    await remember(null);
  }, [forget, remember]);

  const deleteAccount = useCallback(async () => {
    await authApi.deleteAccount();
    await forget();
    await remember(null);
  }, [forget, remember]);

  const value = useMemo(
    () => ({ user, ready, signIn, link, unlink, finishReturn, refreshAccount, logout, deleteAccount }),
    [user, ready, signIn, link, unlink, finishReturn, refreshAccount, logout, deleteAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
