import { useRouter, type Href } from "expo-router";
import { useCallback } from "react";

/** 윈도우에서 만든 주소 타입에는 묶음 폴더 안의 첫 화면 "/" 가 빠져서 (expo-router 58.1) 타입을 붙여 둔다 */
export const HOME = "/" as Href;

/** 뒤로 간다. 주소로 바로 열어 돌아갈 화면이 없으면 fallback 으로 */
export function useLeave(fallback: Href = HOME) {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  }, [fallback, router]);
}
