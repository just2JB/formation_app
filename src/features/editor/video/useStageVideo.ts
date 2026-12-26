import { useCallback, useEffect, useRef, useState } from "react";
import { tell } from "@/lib/dialogs";
import type { MediaSource } from "@/lib/media/pickMedia";
import { getStageVideo, pickStageVideo, saveStageVideo, stageVideos, type StageVideo } from "@/lib/storage/localVideo";
import { t } from "@/model/i18n";

/** 영상 맞추기 막대를 끄는 동안 계속 쓰지 않게 */
const SAVE_DELAY_MS = 400;

/** 이 대형에 붙인 영상 */
export function useStageVideo(choreoId: string) {
  // 앱을 켤 때 읽어 두므로 (boot) 보통은 처음부터 있다
  const [video, setVideo] = useState<StageVideo | null>(() => stageVideos.get()?.[choreoId] ?? null);
  /** 고른 영상을 앱에 넣는 중 */
  const [busy, setBusy] = useState(false);
  const now = useRef(video);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const show = useCallback((next: StageVideo | null) => {
    now.current = next;
    setVideo(next);
  }, []);

  const flush = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    void saveStageVideo(choreoId, now.current).catch(() => {});
  }, [choreoId]);

  useEffect(() => {
    alive.current = true;
    getStageVideo(choreoId)
      .then((saved) => alive.current && !now.current && show(saved))
      .catch(() => {});
    return () => {
      alive.current = false;
      flush();
    };
  }, [choreoId, flush, show]);

  const patch = useCallback(
    (part: Partial<StageVideo>) => {
      if (!now.current) return;
      show({ ...now.current, ...part });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush, show],
  );

  /** 새로 골라 넣은 영상 (고르지 않았거나 못 넣었으면 null) */
  const pick = useCallback(
    async (from: MediaSource) => {
      try {
        const picked = await pickStageVideo(from, () => setBusy(true));
        if (!picked) return null;
        await saveStageVideo(choreoId, picked);
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        if (alive.current) show(picked);
        return picked;
      } catch {
        tell(t("영상을 넣지 못했어요"), t("저장 공간이 넉넉한지 확인한 뒤 다시 골라 주세요."));
        return null;
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [choreoId, show],
  );

  const remove = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    show(null);
    void saveStageVideo(choreoId, null).catch(() => {});
  }, [choreoId, show]);

  return { video, busy, pick, patch, remove };
}
