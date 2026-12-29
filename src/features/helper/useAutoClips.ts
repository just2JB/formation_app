import { useEffect } from "react";
import { SETTINGS, useSavedFlag, useSavedSetting } from "@/lib/storage/useSavedSetting";
import type { ClipId } from "@/model/helperClips";
import { clipBit } from "./ClipCard";
import { isBusy, pressedSince, showClip } from "./helper";

/** 3D 로 바뀌는 모습 · 이동 경로가 다 보이고 나서 */
const WAIT_MS = 900;

/** 헷갈리기 쉬운 것을 처음 켰을 때 사용법 영상을 한 번 보인다: 3D 는 방향과 몸 높이, 다음 대형은 동선 휘기 (bends: 휠 길을 보여 주는 버튼) */
export function useAutoClips(editing: boolean, view: { view3d: boolean; next: boolean }, bends: string | null) {
  const [on] = useSavedFlag(SETTINGS.helper);
  const [seen] = useSavedSetting(SETTINGS.helperClips);
  const fresh = (id: ClipId) => !(seen & clipBit(id));
  const clip: ClipId | null = !on || !editing ? null : view.view3d && fresh("pose") ? "pose" : view.next && bends === "next" && !view.view3d && fresh("curve") ? "curve" : null;
  useEffect(() => {
    if (!clip) return undefined;
    const since = Date.now();
    const timer = setTimeout(() => {
      // 벌써 직접 해 보고 있으면 가로막지 않는다. 다음에 켤 때 보인다
      if (!isBusy() && !pressedSince(since)) showClip(clip);
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [clip]);
}
