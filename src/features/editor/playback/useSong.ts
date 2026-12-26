import { useAudioPlayer, type AudioPlayer } from "expo-audio";
import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { createSongClock } from "@/model/songClock";

export type SongState = "none" | "loading" | "ready" | "error";
export type Song = ReturnType<typeof createSong>;

/** 음원이 열렸는지 재생기에 묻는 간격 */
const OPEN_LOOK_MS = 100;

/** 음원 재생기 하나에 시키는 일. 위치를 옮기는 중인지 · 끝까지 나왔는지를 기억한다 */
function createSong(player: AudioPlayer) {
  /** 옮기는 중이면 그 번호 (0 = 아님). 끝날 때까지 재생기가 알려 주는 옛 위치를 쓰지 않는다 */
  let moving = 0;
  let moveNo = 0;
  /** 옮겨 두고 아직 틀지 않은 위치 (같은 자리면 다시 옮기지 않는다) */
  let parked: number | null = null;
  let ended = false;
  const heard = () => player.currentTime * 1000;
  const clock = createSongClock(heard);

  /** 위치 옮기기. 다 옮기면 끝난다 */
  const moveTo = (ms: number) => {
    moveNo += 1;
    const no = moveNo;
    moving = no;
    ended = false;
    parked = null;
    const done = () => {
      if (moving !== no) return;
      moving = 0;
      parked = ms;
      clock.reset();
    };
    // 허용 오차 0: iOS 는 주지 않으면 가까운 자리로 대충 옮겨 박이 어긋난다
    return player.seekTo(ms / 1000, 0, 0).then(done, done);
  };

  return {
    player,
    /** 지금 곡 위치 (재생 중) */
    now: (rate: number) => clock.read(rate),
    /** 재생기가 말하는 그대로. 박 소리를 맞출 때처럼 정확해야 할 때만 쓴다 (안드로이드는 물을 때마다 잠깐 멈춘다) */
    heard,
    moving: () => moving !== 0,
    ended: () => ended,
    finish: () => {
      ended = true;
    },
    moveTo,
    /** 그 자리에서 틀 준비 */
    park: (ms: number) => (parked === ms ? Promise.resolve() : moveTo(ms)),
    play: () => {
      parked = null;
      clock.reset();
      player.play();
    },
    pause: () => player.pause(),
    setRate: (rate: number) => player.setPlaybackRate(rate, "high"),
    /** 배속을 바꿔도 음높이는 그대로 */
    keepPitch: () => tune(player, { shouldCorrectPitch: true }),
  };
}

/** 재생기 값 바꾸기. 화면을 떠나 정리된 재생기는 값을 넣으면 오류를 낸다 */
function tune(player: AudioPlayer, part: Partial<Pick<AudioPlayer, "volume" | "shouldCorrectPitch">>) {
  try {
    Object.assign(player, part);
  } catch {
    /* ignore */
  }
}

type Options = {
  /** 음악 볼륨 0~1 */
  volume: number;
  muted: boolean;
  /** 음원이 있는데 파일을 아직 받는 중 (클라우드 대형) */
  fetching: boolean;
};

/** 대형에 연결한 음원: 재생기와 불러오는 상태 · 길이 */
export function useSong(uri: string | null, { volume, muted, fetching }: Options) {
  const player = useAudioPlayer(uri ? { uri } : null, { updateInterval: 100 });
  const song = useMemo(() => createSong(player), [player]);

  // 안드로이드는 위치를 옮길 때마다 잠깐 isLoaded 가 꺼진다. 한 번 준비된 음원은 계속 준비된 것으로 본다
  // (그러지 않으면 그 사이 끝 시각이 대형 길이로 줄어 재생 위치가 거기에 걸린다)
  const [loaded, setLoaded] = useState<{ uri: string; durationMs: number } | null>(null);
  // 오류 소식은 한 번 왔다가 다음 상태에서 바로 지워진다 → 어느 음원이 실패했는지 적어 둔다. 한 번이라도 열린 음원은 실패로 보지 않는다
  const [failed, setFailed] = useState<string | null>(null);
  const ready = loaded && loaded.uri === uri ? loaded : null;
  const state: SongState = !uri ? (fetching ? "loading" : "none") : ready ? "ready" : failed === uri ? "error" : "loading";

  // 음원을 바꾸면 재생기도 새로 생기므로 볼륨을 다시 넣는다.
  // 끌 때도 재생기의 muted 를 쓰지 않는다: 안드로이드는 볼륨을 조금 뒤에 바꾸는데, 곧바로 muted 를 넣으면 아직 바뀌지 않은 볼륨으로 되돌려 놓는다
  useEffect(() => tune(player, { volume: muted ? 0 : volume }), [player, volume, muted]);

  useEffect(() => {
    if (!uri) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const learn = (sec: number) => {
      const durationMs = Number.isFinite(sec) ? sec * 1000 : 0;
      setLoaded((prev) => (prev?.uri === uri && (durationMs <= 0 || prev.durationMs === durationMs) ? prev : { uri, durationMs }));
    };
    const fail = () => {
      if (timer) clearTimeout(timer);
      setFailed(uri);
    };
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (s.didJustFinish) song.finish();
      if (s.error) fail();
      // 웹 빌드의 상태값은 파일을 열기 전에도 isLoaded 라고 한다 → 웹은 재생기에 직접 묻는다
      else if (Platform.OS === "web" ? player.isLoaded : s.isLoaded) learn(s.duration);
    });
    // 작은 파일은 듣기 시작하기도 전에 열려 (또는 실패해) 그 소식을 놓친다. 소식은 다시 오지 않으니 직접 묻는다
    const look = () => {
      if (player.isLoaded) learn(player.duration);
      else if (Platform.OS === "android" && player.currentStatus.playbackState === "idle") fail();
      else timer = setTimeout(look, OPEN_LOOK_MS);
    };
    look();
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, [uri, player, song]);

  return { song, state, durationMs: ready?.durationMs ?? 0 };
}
