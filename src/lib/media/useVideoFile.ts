import { useVideoPlayer, type VideoPlayer, type VideoSource } from "expo-video";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { Platform, type LayoutChangeEvent } from "react-native";

/** 안드로이드는 그릴 면보다 해독이 먼저 시작되면 (화면을 막 열거나 돌렸을 때) 끝까지 검게 나올 수 있어, 면이 생긴 뒤에 연다 */
const LATE_OPEN = Platform.OS === "android";
/** 보일 것이 없는 음원의 그림은 이 크기로 숨겨 둔다 */
export const HIDDEN_PX = 1;

/** 재생기가 다음 상태를 알려 올 때까지 */
const nextStatus = (player: VideoPlayer) =>
  new Promise<void>((done) => {
    const sub = player.addListener("statusChange", () => {
      sub.remove();
      done();
    });
  });

type How = {
  /** 아직 열지 않고, 들고 있던 파일을 그대로 둔다 */
  hold?: boolean;
  /** 멈춘 채로 연다. 아니면 앞 파일을 틀던 재생기는 이어서 튼다 */
  still?: boolean;
};

/**
 * 기기에 있는 파일을 트는 재생기. source 가 바뀌면 같은 재생기에 그 파일을 넣는다 (객체면 다시 그려도 같은 객체여야 한다).
 * drawn: 영상처럼 화면에 그리는 파일이면 onPlaced 를 VideoPicture 에 넘긴다.
 * loaded: 지금 재생기에 든 파일. 다 바뀔 때까지는 재생기가 말하는 상태도 앞 파일의 것이다
 */
export function useVideoFile(source: VideoSource, drawn: boolean, setup: (player: VideoPlayer) => void, { hold = false, still = false }: How = {}) {
  const late = LATE_OPEN && drawn;
  const [first] = useState(() => (late || hold ? null : source));
  const player = useVideoPlayer(first, setup);
  const [loaded, setLoaded] = useState(first);
  const [placed, setPlaced] = useState(false);
  const onPlaced = useCallback((e: LayoutChangeEvent) => setPlaced(e.nativeEvent.layout.width > HIDDEN_PX), []);

  const open = useEffectEvent(async (isAlive: () => boolean) => {
    if (still) player.pause();
    await player.replaceAsync(source).catch(() => {});
    // 웹 빌드의 재생기는 앞 파일을 열지 못했다는 상태를 새 파일의 소식이 올 때까지 들고 있다
    if (Platform.OS === "web" && player.status === "error") await nextStatus(player);
    if (isAlive()) setLoaded(source);
  });
  const wanted = !hold && loaded !== source && (placed || !late);
  useEffect(() => {
    if (!wanted) return undefined;
    let alive = true;
    const go = () => void open(() => alive);
    // 자리를 잡고 한 번 그려져야 영상을 그릴 면이 생긴다
    let frame = late ? requestAnimationFrame(() => (frame = requestAnimationFrame(go))) : 0;
    if (!late) go();
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [late, player, source, wanted]);
  return { player, onPlaced, loaded };
}
