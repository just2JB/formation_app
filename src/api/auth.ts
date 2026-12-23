import { api, refreshSession, setAccessToken, type SessionUser } from "./client";

type AuthResponse = { accessToken?: string; token?: string; user?: SessionUser };

export async function login(email: string, password: string) {
  const { data } = await api.post<AuthResponse>("/api/auth/login", { email, password });
  const token = data.accessToken || data.token;
  if (token) setAccessToken(token);
  return data.user ?? null;
}

/** 저장된 refresh 쿠키로 세션을 다시 받는다. 쿠키가 없거나 만료면 401 */
export async function restoreSession() {
  const data = await refreshSession();
  return data.user ?? null;
}

export async function logout() {
  try {
    await api.post("/api/auth/logout", {});
  } finally {
    setAccessToken(null);
  }
}
