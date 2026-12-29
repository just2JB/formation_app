import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { readyUrl, type ReturnAsk } from "@/api/auth";
import { createSavedStore } from "../storage/savedStore";

/**
 * 브라우저 창에서 로그인하고 앱으로 돌아오기.
 * 창을 열기 전에 비밀값(verifier)을 만들어 두고 서버에는 지문(challenge)만 보낸다. 돌아올 때 받는 표는
 * 비밀값이 있어야 쓸 수 있어, 다른 앱이 돌아오는 주소를 가로채도 로그인하지 못한다 (서버 utils/appReturn.js).
 */
export type ReturnParams = {
  /** 로그인할 표 */
  ticket?: string;
  /** 지금 계정에 연결할 표. 연결하러 갔다가 안 됐으면 error 와 함께 빈 글자로 온다 */
  connect?: string;
  error?: string;
};

type Secret = { verifier: string; madeAt: number };
const NONE: Secret = { verifier: "", madeAt: 0 };
/** 비밀값. 기기에 적어 둔다: 브라우저 창을 보는 사이 안드로이드가 앱을 끄면, 다시 켜진 앱이 app/auth.tsx 에서 이어서 마친다 */
const secret = createSavedStore<Secret>({
  at: "yeogi.authVerifier.v1",
  read: (raw) => ((raw as Secret | null)?.verifier ? (raw as Secret) : NONE),
});
/**
 * 이 동안은 같은 비밀값을 쓴다. 여는 주소가 같아야, 인증 번호를 보러 나갔다가 앱에서 다시 누른 사람에게 보던 창이 이어진다
 * (plugins/withAndroidFixes.js). 서버가 창 하나를 기다리는 10분의 절반: 이어 본 창에 5분은 남는다
 */
const SAME_WINDOW_MS = 5 * 60 * 1000;
/** 이보다 오래된 비밀값은 쓰지 않는다: 서버가 창을 기다리는 시간이 지나 이 비밀값으로 돌아올 창이 없다 */
const LIVE_MS = SAME_WINDOW_MS + 11 * 60 * 1000;
/** 안드로이드: 앱이 앞으로 온 것을 돌아온 주소보다 먼저 알 때가 있다. 창을 닫은 것으로 보기 전에 기다리는 시간 */
const LATE_URL_MS = 1500;

/**
 * 브라우저 창에서 앱으로 돌아오는 주소.
 * Expo Go 는 exp://…/--/auth 만 받는데, 안드로이드용 58.0.7 은 자기가 Expo Go 인 것을 알리지 않아 createURL 이 app.json 의 scheme 을 준다
 */
function returnAddress() {
  const host = Constants.expoConfig?.hostUri;
  return isRunningInExpoGo() && host ? `exp://${host}/--/auth` : Linking.createURL("auth");
}

/** 서버에 보낼 지문 */
async function makeChallenge() {
  let { verifier, madeAt } = await secret.load();
  if (!verifier || Date.now() - madeAt > SAME_WINDOW_MS) {
    const bytes = await Crypto.getRandomBytesAsync(32);
    verifier = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    madeAt = Date.now();
    await secret.change(() => ({ verifier, madeAt }));
  }
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 적어 둔 비밀값 (없으면 빈 글자). 한 번만 쓴다 */
export async function takeVerifier(): Promise<string> {
  const { verifier, madeAt } = await secret.load();
  await secret.change(() => NONE);
  return Date.now() - madeAt < LIVE_MS ? verifier : "";
}

let waiting = false;
/** 창을 연 쪽이 돌아오는 주소를 기다리고 있는지 */
export const isWaitingForReturn = () => waiting;

/**
 * 안드로이드: 로그인 창을 띄울 브라우저를 미리 켜고 서버와 이어 둔다. 누른 뒤에 하면 그동안 창이 비어 있어 멈춘 것처럼 보인다.
 * → 로그인 화면을 떠날 때 부를 것
 */
export function warmBrowser() {
  if (Platform.OS !== "android") return undefined;
  // 창을 띄울 브라우저가 없어도 여기서는 알리지 않는다. 버튼을 누를 때 안다
  const ignore = () => {};
  WebBrowser.warmUpAsync()
    .then(() => WebBrowser.mayInitWithUrlAsync(readyUrl))
    .catch(ignore);
  return () => void WebBrowser.coolDownAsync().catch(ignore);
}

/** 브라우저 창을 열고 돌아올 때까지 기다린다. 그냥 닫았으면 null */
export async function openForReturn(urlOf: (ask: ReturnAsk) => string): Promise<ReturnParams | null> {
  const returnUrl = returnAddress();
  const url = urlOf({ challenge: await makeChallenge(), returnUrl });
  let heard: (url: string) => void = () => {};
  const late = new Promise<string>((resolve) => {
    heard = resolve;
  });
  const listening = Linking.addEventListener("url", (event) => {
    if (event.url.startsWith(returnUrl)) heard(event.url);
  });
  waiting = true;
  try {
    // 안드로이드: 창을 닫으면 앱의 첫 화면을 다시 띄우는데(proxy), Expo Go 에서는 그것이 우리 앱이 아니라 Expo Go 의 홈이다
    const result = await WebBrowser.openAuthSessionAsync(url, returnUrl, { useProxyActivity: !isRunningInExpoGo() });
    const back =
      result.type === "success"
        ? result.url
        : Platform.OS === "android"
          ? await Promise.race([late, new Promise<null>((resolve) => setTimeout(() => resolve(null), LATE_URL_MS))])
          : null;
    return back ? (Linking.parse(back).queryParams as ReturnParams) : null;
  } finally {
    waiting = false;
    listening.remove();
  }
}
