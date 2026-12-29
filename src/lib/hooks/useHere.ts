import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

/** 지금 이 화면을 보고 있는지 묻는 함수. 오래 기다린 뒤에 이어서 할지 정할 때 쓴다 */
export function useHere(): () => boolean {
  const here = useRef(false);
  useFocusEffect(
    useCallback(() => {
      here.current = true;
      return () => {
        here.current = false;
      };
    }, []),
  );
  return useCallback(() => here.current, []);
}
