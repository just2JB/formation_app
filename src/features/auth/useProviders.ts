import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { wakeServer, type Provider } from "@/api/auth";

const ALL: Provider[] = ["kakao", "google", "apple"];
const NO_APPLE = ALL.filter((one) => one !== "apple");

/**
 * 로그인할 수 있는 회사들. 버튼이 나중에 끼어들지 않게 처음부터 모두 두고, 서버에 Apple 키가 없다고 답할 때만 뺀다.
 * iOS 에서는 늘 둔다 (App Store 심사 지침 4.8)
 */
export function useProviders(): Provider[] {
  const [apple, setApple] = useState(true);
  useEffect(() => {
    // 버튼을 누르기 전에 잠든 서버를 깨워 두는 일이기도 하다
    wakeServer().then(
      (ready) => setApple(Platform.OS === "ios" || ready.includes("apple")),
      () => {},
    );
  }, []);
  return apple ? ALL : NO_APPLE;
}
