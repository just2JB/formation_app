import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { ASKS_PHOTOS, ASKS_SAVE, readPhotoAccess, readSaveAccess, type Access } from "@/lib/media/permissions";

type State = { photos: Access | null; save: Access | null };

/** 지금 받은 권한. 기기 설정에서 바꾸고 돌아왔을 때도 새로 읽는다 */
export function useAccess() {
  const [access, setAccess] = useState<State>({ photos: null, save: null });
  const read = useCallback(async () => {
    const [photos, save] = await Promise.all([
      ASKS_PHOTOS ? readPhotoAccess().catch(() => null) : null,
      ASKS_SAVE ? readSaveAccess().catch(() => null) : null,
    ]);
    setAccess({ photos, save });
  }, []);
  useFocusEffect(
    useCallback(() => {
      void read();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void read();
      });
      return () => sub.remove();
    }, [read]),
  );
  return { access, read };
}
