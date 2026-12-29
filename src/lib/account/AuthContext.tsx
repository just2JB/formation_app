import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as authApi from "@/api/auth";
import { setSignedOutHandler, type Account } from "@/api/client";
import { clearCloudAudio } from "../cloud/cloudAudio";
import { clearCloudDocs, moveUnsent, unsentIds } from "../cloud/cloudChoreo";
import { isCloudOpen, moveLinks } from "../cloud/cloudCopy";
import { diskDone, openCloud } from "../cloud/cloudStore";
import { createSavedStore, useSaved } from "../storage/savedStore";
import { openForReturn, takeVerifier, warmBrowser, type ReturnParams } from "./authReturn";
import { connectLogin, type OnServer } from "./connectLogin";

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
  /** 브라우저 창에서 로그인한다. 서버를 깨운 뒤에 부른다 (wakeServer). 창을 그냥 닫았으면 false */
  signIn: (provider: authApi.Provider) => Promise<boolean>;
  /**
   * 브라우저 창에서 다른 회사로 로그인해 지금 계정에 연결한다. 그 뒤로는 어느 쪽으로 로그인해도 이 계정이다.
   * isHere: 서버를 기다리는 사이 화면을 떠났으면 창을 열지 않는다
   */
  connect: (provider: authApi.Provider, onServer: OnServer, isHere: () => boolean) => Promise<void>;
  /** 로그인 회사 하나를 뗀다. 다른 기기는 로그아웃된다 */
  disconnect: (provider: authApi.Provider) => Promise<void>;
  /** 동아리 계정 연동을 푼다. 연동은 동아리 웹에서만 한다 */
  unlink: () => Promise<void>;
  /** 브라우저 창에서 받아 온 것으로 로그인이나 연결을 마친다 */
  finishReturn: (params: ReturnParams, onServer?: OnServer) => Promise<void>;
  /** 계정을 새로 받는다: 동아리 웹이나 다른 기기에서 바꿨을 수 있다 */
  refreshAccount: () => Promise<Account>;
  /** 이 기기에 남은 클라우드 대형까지 지운다 */
  logout: () => Promise<void>;
  /** 탈퇴: 클라우드의 내 대형까지 지운다 */
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const remember = (user: Account | null) => lastAccount.change(() => ({ user }));

const currentId = () => lastAccount.get()?.user?._id;

/** 이 계정에 합친 계정으로 이 기기에 남긴 것을 이어받는다. 다른 기기에서 합쳤을 수도 있다 */
async function takeMerged({ _id, merged = [] }: Account) {
  for (const from of merged) {
    await moveLinks(from, _id).catch(() => {});
    await moveUnsent(from, _id).catch(() => {});
  }
}

/**
 * 서버가 알려 준 지금 계정을 적는다. was: 물어볼 때의 계정.
 * 다른 기기에서 이 계정을 다른 계정에 합쳤으면 로그인도 그 계정으로 이어져 있다 (서버 handOver.js)
 */
async function adopt(next: Account, was = currentId()) {
  if (!was) return;
  const moved = next._id !== was;
  if (moved) await diskDone();
  const unsent = moved ? await unsentIds(was) : [];
  // 그사이 로그아웃했거나 다른 계정으로 바꿨다
  if (was !== currentId()) return;
  if (!moved) {
    await takeMerged(next);
    return remember(next);
  }
  // 아직 보내지 못한 변경이 있으면 다음에 바꾼다. 그때까지는 예전 계정인 채로도 똑같이 열고 저장된다
  if (unsent.length || isCloudOpen()) return;
  // 계정부터 바꾼다: 치우는 사이에 여는 대형도 새 계정으로 열리게
  openCloud(next._id);
  await remember(next);
  await takeMerged(next);
}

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

  const finishReturn = useCallback(async ({ ticket, connect: connecting, error }: ReturnParams, onServer: OnServer = () => {}) => {
    const verifier = await takeVerifier();
    // 로그인하러 간 적이 없다: 이미 쓴 주소로 다시 열렸거나 남이 보낸 주소다. 주소에 적힌 말(error)은 보여 주지 않는다
    if (!verifier) return;
    if (error) throw new Error(error);
    if (connecting) {
      const next = await connectLogin(connecting, verifier, onServer);
      if (next) await adopt(next);
      return;
    }
    if (!ticket) return;
    const next = await authApi.exchange(ticket, verifier);
    openCloud(next._id);
    await takeMerged(next);
    await remember(next);
  }, []);

  const signIn = useCallback(
    async (provider: authApi.Provider) => {
      const back = await openForReturn((ask) => authApi.signInUrl(provider, ask));
      if (back) await finishReturn(back);
      return Boolean(back);
    },
    [finishReturn],
  );

  const refreshAccount = useCallback(async () => {
    const was = currentId();
    const next = await authApi.fetchAccount();
    await adopt(next, was);
    return next;
  }, []);

  const connect = useCallback(
    async (provider: authApi.Provider, onServer: OnServer, isHere: () => boolean) => {
      const cool = warmBrowser();
      try {
        // 잠든 서버를 깨우고, 로그인이 풀렸으면 창을 열기 전에 알린다
        const { _id } = await refreshAccount();
        if (!isHere()) return;
        onServer(false);
        const back = await openForReturn((ask) => authApi.signInUrl(provider, ask, _id));
        if (back) await finishReturn({ connect: back.connect, error: back.error }, onServer);
      } finally {
        cool?.();
      }
    },
    [refreshAccount, finishReturn],
  );

  const disconnect = useCallback(async (provider: authApi.Provider) => adopt(await authApi.disconnectProvider(provider)), []);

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
    () => ({ user, ready, signIn, connect, disconnect, unlink, finishReturn, refreshAccount, logout, deleteAccount }),
    [user, ready, signIn, connect, disconnect, unlink, finishReturn, refreshAccount, logout, deleteAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
