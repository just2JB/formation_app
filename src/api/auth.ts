import { lang } from "@/model/i18n";
import { api, serverUrl, setAccessToken, type Account } from "./client";

/** 대형 앱 계정 (서버 routes/formationAuth.js). 구글 · 카카오 · Apple 로만 로그인한다. 동아리 계정과의 1:1 연동은 동아리 웹에서 하고, 앱에서는 풀 수만 있다. 화면에는 동아리 이름을 쓰지 않는다 */
const PATH = "/api/formation-auth";

export type Provider = "google" | "kakao" | "apple";
/** 브라우저 창을 열 때 서버에 알리는 것 (lib/account/authReturn.ts) */
export type ReturnAsk = { challenge: string; returnUrl: string };

/** 답만 하는 주소: 서버가 깨어 있는지, 지금 쓸 수 있는 로그인이 무엇인지 */
const READY = `${PATH}/ready`;
export const readyUrl = serverUrl + READY;

/** 잠든 서버를 깨운다. 브라우저 창에서 빈 화면으로 기다리지 않게 창을 열기 전에 부른다. → 서버에 키가 있어 지금 쓸 수 있는 로그인 */
export async function wakeServer(): Promise<string[]> {
  const { data } = await api.get<{ providers?: string[] }>(READY);
  return data.providers ?? [];
}

/** 브라우저 창으로 열 로그인 주소 */
export const signInUrl = (provider: Provider, { challenge, returnUrl }: ReturnAsk) =>
  `${serverUrl}${PATH}/${provider}/start?${new URLSearchParams({ challenge, return: returnUrl, lang: lang() })}`;

/** 브라우저 창에서 받아 온 표를 로그인으로 바꾼다 */
export async function exchange(ticket: string, verifier: string): Promise<Account> {
  const { data } = await api.post<{ accessToken: string; account: Account }>(`${PATH}/exchange`, { ticket, verifier });
  setAccessToken(data.accessToken);
  return data.account;
}

export async function fetchAccount(): Promise<Account> {
  const { data } = await api.get<{ account: Account }>(`${PATH}/me`);
  return data.account;
}

export async function logout() {
  try {
    await api.post(`${PATH}/logout`, {});
  } finally {
    setAccessToken(null);
  }
}

/** 탈퇴: 클라우드의 내 대형까지 지운다 */
export async function deleteAccount() {
  await api.delete(`${PATH}/me`);
  setAccessToken(null);
}

export const unlink = () => api.delete(`${PATH}/link`);
