import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import Constants from "expo-constants";

/**
 * 웹 여기?와 같은 서버(Express)를 그대로 쓴다.
 * refresh 토큰은 서버가 httpOnly 쿠키로 주고, iOS·안드로이드의 기본 쿠키 저장소가 앱을 껐다 켜도 들고 있다.
 * 액세스 토큰(15분)은 메모리에만 둔다.
 */
export const serverUrl: string = (
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? "https://manchui-backend.onrender.com"
).replace(/\/$/, "");

let accessToken: string | null = null;
export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export type SessionUser = {
  _id?: string;
  id?: string;
  username?: string;
  nickname?: string;
  email?: string;
  [key: string]: unknown;
};

type RefreshResponse = { accessToken?: string; token?: string; user?: SessionUser };

export const api = axios.create({ baseURL: serverUrl, withCredentials: true, timeout: 20000 });

let refreshPromise: Promise<RefreshResponse> | null = null;
let onAuthFailure: (() => void) | null = null;
export const setAuthFailureHandler = (handler: (() => void) | null) => {
  onAuthFailure = handler;
};

/** refresh 토큰은 쓸 때마다 바뀌니, 동시에 여러 번 불러도 요청은 하나만 */
export function refreshSession(): Promise<RefreshResponse> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<RefreshResponse>(`${serverUrl}/api/auth/refresh`, {}, { withCredentials: true, timeout: 20000 })
      .then(({ data }) => {
        const token = data.accessToken || data.token;
        if (!token) throw new Error("No access token in refresh response");
        setAccessToken(token);
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const AUTH_PATHS = ["/api/auth/refresh", "/api/auth/login", "/api/auth/session", "/api/auth/logout"];
const isAuthPath = (url = "") => AUTH_PATHS.some((p) => url.includes(p));

api.interceptors.request.use(async (config) => {
  if (!accessToken && !isAuthPath(config.url)) {
    await refreshSession().catch(() => {});
  }
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (!original || original._retry || error.response?.status !== 401 || isAuthPath(original.url)) {
      throw error;
    }
    original._retry = true;
    try {
      await refreshSession();
      return api(original);
    } catch (refreshError) {
      // 연결이 끊겨 못 받은 것과, 서버가 세션을 거절한 것은 다르다: 거절일 때만 로그아웃
      if (isRejected(refreshError)) {
        setAccessToken(null);
        onAuthFailure?.();
      }
      throw refreshError;
    }
  },
);

/** 서버가 답을 했고 401·403 이었나 (네트워크 오류는 false) */
export function isRejected(error: unknown) {
  const status = (error as AxiosError)?.response?.status;
  return status === 401 || status === 403;
}

export function isNetworkError(error: unknown) {
  const e = error as AxiosError;
  return Boolean(e?.isAxiosError && !e.response);
}

export function errorMessage(error: unknown, fallback = "문제가 생겼어요. 잠시 뒤 다시 해 주세요.") {
  if (isNetworkError(error)) return "인터넷에 연결되지 않았어요.";
  const data = (error as AxiosError<{ message?: string }>)?.response?.data;
  return data?.message || fallback;
}
