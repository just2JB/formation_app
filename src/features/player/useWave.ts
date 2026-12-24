import { useEffect, useState } from "react";
import { loadTrack } from "@/lib/media/trackAnalysis";
import { patchPlayerItem, type PlayerItem } from "@/lib/storage/playerShelf";
import { packWave } from "@/model/playerItem";

/** 재생이 먼저 매끄럽게 시작되도록 조금 뒤에 뽑는다 */
const WAIT_MS = 800;
/** 이보다 길거나 큰 음원은 메모리를 많이 써서 뽑지 않는다 */
const MAX_MS = 12 * 60 * 1000;
const MAX_BYTES = 40 * 1024 * 1024;

/** 음원의 파형. 한 번 뽑으면 목록에 남겨 다음부터 바로 보인다. 못 뽑아도 재생은 된다 */
export function useWave(item: PlayerItem, ready: boolean, durationMs: number): number[] | null {
  const [wave, setWave] = useState(item.wave);
  const wanted = !item.video && !wave && ready && durationMs > 0 && durationMs <= MAX_MS && item.bytes <= MAX_BYTES;
  useEffect(() => {
    if (!wanted) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      loadTrack(item.uri)
        .then((track) => {
          const next = packWave(track.peaks);
          if (!next) return;
          void patchPlayerItem(item.id, { wave: next });
          if (alive) setWave(next);
        })
        .catch(() => {});
    }, WAIT_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [item.id, item.uri, wanted]);
  return wave;
}
