import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { wakeServer, type Provider } from "@/api/auth";

/** 로그인할 수 있는 회사들. Apple 은 iOS 에서는 늘 두고 (App Store 심사 지침 4.8), 다른 곳에서는 서버에 키를 넣은 뒤에만 둔다 */
export function useProviders(): Provider[] {
  const [apple, setApple] = useState(Platform.OS === "ios");
  useEffect(() => {
    // 버튼을 누르기 전에 잠든 서버를 깨워 두는 일이기도 하다
    wakeServer().then(
      (ready) => ready.includes("apple") && setApple(true),
      () => {},
    );
  }, []);
  return apple ? ["kakao", "google", "apple"] : ["kakao", "google"];
}
