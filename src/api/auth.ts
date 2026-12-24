import { api, serverUrl, setAccessToken, type Account } from "./client";

/** 대형 앱 계정 (서버 routes/formationAuth.js). 구글 · 카카오 · Apple 로만 로그인하고, 동아리 계정과 1:1 로 연동한다. 화면에는 동아리 이름을 쓰지 않는다 */
const PATH = "/api/formation-auth";

export type Provider = "google" | "kakao" | "apple";
/** 브라우저 창을 열 때 서버에 알리는 것 (lib/account/authReturn.ts) */
export type ReturnAsk = { challenge: string; returnUrl: string };

/** 잠든 서버를 깨운다. 브라우저 창에서 빈 화면으로 기다리지 않게 창을 열기 전에 부른다. → 서버에 키가 있어 지금 쓸 수 있는 로그인 */
export async function wakeServer(): Promise<string[]> {
  const { data } = await api.get<{ providers?: string[] }>(`${PATH}/ready`);
  return data.providers ?? [];
}

/** 브라우저 창으로 열 로그인 주소 */
export const signInUrl = (provider: Provider, { challenge, returnUrl }: ReturnAsk) =>
  `${serverUrl}${PATH}/${provider}/start?${new URLSearchParams({ challenge, return: returnUrl })}`;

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

/** 브라우저 창으로 열 동아리 웹의 연동 화면 주소 */
export async function linkUrl({ challenge, returnUrl }: ReturnAsk): Promise<string> {
  const { data } = await api.post<{ url: string }>(`${PATH}/link/start`, { challenge, return: returnUrl });
  return data.url;
}

export async function completeLink(ticket: string, verifier: string): Promise<Account> {
  const { data } = await api.post<{ account: Account }>(`${PATH}/link/complete`, { ticket, verifier });
  return data.account;
}

export const unlink = () => api.delete(`${PATH}/link`);
