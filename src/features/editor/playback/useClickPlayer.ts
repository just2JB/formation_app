import { useAudioPlayer } from "expo-audio";
import { useEffect, useMemo } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { createClickPlayer, type ClickOptions, type ClickPlayer } from "./clickPlayer";

/** 메트로놈 · 시작 카운트 소리 (clickPlayer.ts). 돌려주는 것은 화면을 떠날 때까지 같은 것이다 */
export function useClickPlayer(options: ClickOptions): ClickPlayer {
  const player = useAudioPlayer(null, { updateInterval: 1000 });
  const counter = useAudioPlayer(null, { updateInterval: 1000 });
  const readOptions = useEvent(() => options);
  const clicks = useMemo(() => createClickPlayer(player, counter, readOptions), [player, counter, readOptions]);
  const { level } = options;
  useEffect(() => clicks.syncLevel(), [clicks, level]);
  useEffect(() => clicks.dispose, [clicks]);
  return clicks;
}
