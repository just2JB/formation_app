import { AxiosError, create, isAxiosError, type InternalAxiosRequestConfig } from "axios";
import Constants from "expo-constants";
import { lang, t } from "@/model/i18n";

/** FormPlay 웹 (formation_web 저장소) */
const WEB = "https://formplay.page";

/**
 * FormPlay 웹과 같은 서버(Express)를 그대로 쓴다. 클라우드를 쓸 때만 부른다. 웹의 /api 가 서버로 넘겨 주므로 로그인 창에도 이 주소만 보인다.
 * 로그인은 대형 앱 계정(api/auth.ts)이다. refresh 토큰은 서버가 httpOnly 쿠키로 주고, iOS·안드로이드의 기본 쿠키 저장소가 앱을 껐다 켜도 들고 있다.
 * 액세스 토큰(15분)은 메모리에만 둔다.
 * EXPO_PUBLIC_API_URL: 개발할 때 다른 서버로 바꿔 보기 (.env 또는 명령 앞에)
 */
export const serverUrl: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ||
  WEB
).replace(/\/$/, "");

/** 대형 웹의 문서들. 스토어에도 같은 주소를 적는다. 앱과 같은 말로 연다 */
const doc = (name: string) => `${WEB}/${name}?lang=${lang()}`;
export const privacyUrl = () => doc("privacy");
export const termsUrl = () => doc("terms");
/** 문의할 곳을 적어 둔 자리 */
export const contactUrl = () => `${privacyUrl()}#contact`;

/** 한동안 쓰지 않은 서버는 깨어나는 데 시간이 걸린다 */
const TIMEOUT_MS = 60000;

let accessToken: string | null = null;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

/** 대형 앱 계정. 대형 웹과 같은 계정이다 */
export type Account = {
  _id: string;
  name: string;
  /** 로그인한 회사가 알려 주지 않으면 null */
  email: string | null;
  /** 연결한 로그인 회사들. 이 가운데 어느 것으로 로그인해도 이 계정이다 */
  providers: string[];
  /** 회사마다 어느 계정인지: 이메일, 없으면 이름. 예전에 기기에 적어 둔 계정에는 없다 */
  logins?: Record<string, string>;
  /** 연동한 동아리 계정. 연동하면 동아리 팀의 대형도 보인다 */
  linked: { name: string } | null;
  /** 이 계정에 합쳐져 없어진 계정들의 _id */
  merged?: string[];
};

type RefreshResponse = { accessToken?: string; token?: string };

const OPTIONS = { baseURL: serverUrl, withCredentials: true, timeout: TIMEOUT_MS };
export const api = create(OPTIONS);
/** 로그인을 잇는 요청만 보낸다: 아래에서 api 에 다는 처리(토큰 붙이기 · 401 이면 다시)가 없다 */
const bare = create(OPTIONS);

/** 서버가 보내는 말도 화면과 같은 말로 (서버 middleware/formationLang.js) */
const withLang = (config: InternalAxiosRequestConfig) => {
  if (lang() !== "ko") config.headers["X-Formation-Lang"] = lang();
  return config;
};
bare.interceptors.request.use(withLang);

let refreshPromise: Promise<void> | null = null;
let onSignedOut: (() => void) | null = null;
/** 서버가 로그인을 더 이어 주지 않을 때 (기간이 끝남 · 다른 기기에서 비밀번호를 바꿈) */
export const setSignedOutHandler = (handler: (() => void) | null) => {
  onSignedOut = handler;
};

/** 액세스 토큰을 새로 받는다. 동시에 여러 번 불러도 요청은 하나만 */
function refreshSession(): Promise<void> {
  refreshPromise ??= bare
    .post<RefreshResponse>("/api/formation-auth/refresh", {})
    .then(({ data }) => {
      const token = data.accessToken || data.token;
      if (!token) throw new Error("No access token in refresh response");
      setAccessToken(token);
    })
    .catch((error) => {
      // 연결이 끊겨 못 받은 것과, 서버가 세션을 거절한 것은 다르다: 거절일 때만 로그아웃
      if (isSignedOut(error)) {
        setAccessToken(null);
        onSignedOut?.();
      }
      throw error;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

/** 로그인하기 전에 부르는 주소: 토큰 없이 보내고, 401 이어도 세션을 잇지 않는다 */
const isPublicPath = (url = "") => /\/formation-auth\/(ready|exchange|logout)$/.test(url);

api.interceptors.request.use(async (config) => {
  if (!accessToken && !isPublicPath(config.url)) await refreshSession();
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return withLang(config);
});

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (!original || original._retry || error.response?.status !== 401 || isPublicPath(original.url)) throw error;
    original._retry = true;
    await refreshSession();
    return api(original);
  },
);

/** 서버의 답 번호. 답을 못 받았으면 undefined */
export function statusOf(error: unknown): number | undefined {
  return (error as AxiosError)?.response?.status;
}

/** 서버가 로그인을 받아 주지 않았나 (네트워크 오류는 false) */
export function isSignedOut(error: unknown) {
  return statusOf(error) === 401;
}

export function isNetworkError(error: unknown) {
  const e = error as AxiosError;
  return Boolean(e?.isAxiosError && !e.response);
}

/** 서버가 준 말. 화면이 한국어가 아닌데 한국어로 왔으면 쓰지 않는다 */
export function serverSaid(error: unknown): string | undefined {
  const said = (error as AxiosError<{ message?: string }>)?.response?.data?.message;
  return said && (lang() === "ko" || !/[가-힣]/.test(said)) ? said : undefined;
}

/** 연결하려는 로그인으로 따로 쓰던 계정에 든 것 */
export type OtherAccount = { count: number; linked: boolean };
/** 합칠지 먼저 물어야 해서 연결하지 않았으면 그 계정에 든 것. 다른 오류면 undefined */
export const otherAccountOf = (error: unknown) => (error as AxiosError<{ other?: OtherAccount }>)?.response?.data?.other;

/** 알림에 보일 말: 서버가 준 말, 연결이 끊겼으면 그 말, 우리가 만든 오류면 그 말 */
export function errorMessage(error: unknown, fallback = t("문제가 생겼어요. 잠시 뒤 다시 해 주세요.")) {
  if (isNetworkError(error)) return t("서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.");
  if (isAxiosError(error)) {
    if (isSignedOut(error) && !isPublicPath(error.config?.url)) return t("로그인이 풀렸어요. 다시 로그인해 주세요.");
    return serverSaid(error) ?? fallback;
  }
  return (error instanceof Error && error.message) || fallback;
}
