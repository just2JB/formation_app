import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as authApi from "@/api/auth";
import { setSignedOutHandler, type Account } from "@/api/client";
import { clearCloudAudio } from "../cloud/cloudAudio";
import { clearCloudDocs } from "../cloud/cloudChoreo";
import { openCloud } from "../cloud/cloudStore";
import { createSavedStore, useSaved } from "../storage/savedStore";
import { openForReturn, takeVerifier, type ReturnParams } from "./authReturn";

/** 지난번에 로그인한 계정 */
const lastAccount = createSavedStore<{ user: Account | null }>({
  at: "yeogi.account.v1",
  read: (raw) => ({ user: (raw as Account | null)?._id ? (raw as Account) : null }),
  write: ({ user }) => user,
});
export const loadAccount = async () => (await lastAccount.load()).user;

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

const remember = (user: Account | null) => lastAccount.change(() => ({ user }));

/**
 * 클라우드를 쓸 때만 필요한 로그인. 앱을 켤 때 서버를 부르지 않는다:
 * 지난번에 로그인한 사람만 기기에서 읽고, 세션은 클라우드를 처음 부를 때 서버가 이어 준다 (api/client.ts).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const saved = useSaved(lastAccount);
  const user = saved?.user ?? null;
  const [unread, setUnread] = useState(false);
  const ready = saved != null || unread;

  useEffect(() => {
    // 보통은 켤 때 이미 읽었다 (boot.ts). 읽지 못했으면 이번에는 로그인하지 않은 것으로
    loadAccount().catch(() => setUnread(true));
    // 로그인이 풀렸을 뿐이면 보내지 못한 변경이 남아 있을 수 있어, 기기의 사본은 지우지 않는다
    setSignedOutHandler(() => void remember(null));
    return () => setSignedOutHandler(null);
  }, []);

  const finishReturn = useCallback(async ({ ticket, linkTicket, error }: ReturnParams) => {
    const verifier = await takeVerifier();
    // 로그인하러 간 적이 없다: 이미 쓴 주소로 다시 열렸거나 남이 보낸 주소다. 주소에 적힌 말(error)은 보여 주지 않는다
    if (!verifier) return;
    if (error) throw new Error(error);
    if (ticket) {
      const next = await authApi.exchange(ticket, verifier);
      openCloud(next._id);
      await remember(next);
    } else if (linkTicket) await remember(await authApi.completeLink(linkTicket, verifier));
  }, []);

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
    // 요청이 가는 사이 로그아웃했거나 다른 계정으로 바꿨을 수 있다
    if (next._id === lastAccount.get()?.user?._id) await remember(next);
  }, []);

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
  }, [forget]);

  const deleteAccount = useCallback(async () => {
    await authApi.deleteAccount();
    await forget();
    await remember(null);
  }, [forget]);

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
