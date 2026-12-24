import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { BackHandler } from "react-native";
import type { PlayerItem } from "@/lib/storage/playerShelf";

/** 목록에서 여러 개 고르기. ids: 고른 것들 (고르는 중이 아니면 null) */
export function usePicking() {
  const [ids, setIds] = useState<string[] | null>(null);
  const start = useCallback((item: PlayerItem) => setIds([item.id]), []);
  const stop = useCallback(() => setIds(null), []);
  const toggle = useCallback(
    ({ id }: PlayerItem) => setIds((now) => now && (now.includes(id) ? now.filter((one) => one !== id) : [...now, id])),
    [],
  );

  const on = ids != null;
  // 안드로이드의 뒤로는 화면을 나가지 않고 고르기만 끝낸다
  useFocusEffect(
    useCallback(() => {
      if (!on) return undefined;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        stop();
        return true;
      });
      return () => sub.remove();
    }, [on, stop]),
  );
  return { ids, setIds, start, stop, toggle };
}
