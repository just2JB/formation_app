import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from "expo-audio";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import { useLatest } from "@/lib/hooks/useLatest";
import { planCountIn } from "@/model/clickTrack";
import { COUNT_5678, countInLength, countInNumber, gridCount, gridIndexAt } from "@/model/formationModel";
import { NO_LOOP, activeLoop, loopStartPoint, withLoopOn, withLoopPoint, type LoopRange } from "@/model/loop";
import { createSongClock } from "@/model/songClock";
import { createTicker } from "@/model/ticker";
import type { TempoGrid } from "@/model/types";
import { untilReady, useClickPlayer, type CountInPlan } from "./useClickPlayer";

export type AudioState = "none" | "loading" | "ready" | "error";
/** 재생 프레임마다 다시 그리지 않고 지금 곡 위치를 볼 때 (영상이 따라가기) */
export type PlaybackClock = {
  /** 지금 곡 시각 (ms) */
  now: () => number;
  /** 곡이 실제로 흐르는 중 (준비 · 시작 카운트 · 위치 옮기는 동안은 거짓) */
  running: () => boolean;
  /** 앱 안 시계로 가는 중이면 ms 만큼 옮기고 참. 음원이나 박 소리가 시계를 정하는 중이면 거짓 */
  nudge: (ms: number) => boolean;
};

type PlaybackOptions = {
  /** 박 계산표 (박자 카운트를 껐거나 템포가 없으면 null) */
  grid?: TempoGrid | null;
  /** 박마다 소리 */
  metronome?: boolean;
  /** 음악은 끄고 박 소리만 (박 계산표가 있을 때만) */
  musicOff?: boolean;
  /** 메트로놈 · 카운트 소리 크기 0~1 */
  clickVolume?: number;
  countdownSec?: number;
  /** 시작 카운트를 박자로 센다 (박 계산표가 있을 때만) */
  countInBeats?: boolean;
  /** 음악 볼륨 0~1 */
  volume?: number;
  /** 배속 (피치 유지) */
  rate?: number;
  /** 음원이 없을 때 여기까지는 재생한다 (같이 보는 영상의 끝) */
  tailMs?: number;
  /** 음원이 있는데 파일을 아직 받는 중 (클라우드 대형): 재생을 누르면 받을 때까지 기다린다 */
  fetching?: boolean;
};

/** 재생기를 준비하는 데 이보다 오래 걸리면 버튼에 준비 중 표시 (금방 끝나면 깜빡이지 않게) */
const SLOW_START_MS = 250;
/** 끌어 옮기던 손이 이만큼 멈추면 다시 튼다 (웹과 같게) */
const SCRUB_RESUME_MS = 180;
/** 음원이 열렸는지 재생기에 묻는 간격 */
const OPEN_LOOK_MS = 100;

/** 재생기 값 바꾸기. 화면을 떠나 정리된 재생기는 값을 넣으면 오류를 낸다 */
function tune(player: AudioPlayer, part: Partial<Pick<AudioPlayer, "volume" | "muted" | "shouldCorrectPitch">>) {
  try {
    Object.assign(player, part);
  } catch {
    /* ignore */
  }
}

/**
 * 재생 시계. 로컬 음원 URI가 있으면 음원 위치가 시계, 없으면 앱 안 시계.
 * 배속(피치 유지) · 구간 반복(A-B) · 메트로놈 · 재생 전 카운트인(초 / 박자 · 4/8/5·6·7·8) 지원.
 *
 * 재생 위치는 프레임마다 바뀌므로 상태(state)가 아니라 time 으로 준다: 필요한 곳만 구독한다 (useTicker).
 */
export function usePlayback(audioUri: string | null, formationsEndMs: number, options?: PlaybackOptions) {
  const grid = options?.grid ?? null;
  const musicOff = Boolean(grid && options?.musicOff);
  const metronome = Boolean(grid && options?.metronome) || musicOff;
  const clickVolume = options?.clickVolume ?? 0.7;
  const countdownSec = options?.countdownSec ?? 0;
  const countInBeats = options?.countInBeats ?? false;
  const volume = options?.volume ?? 1;
  const rate = options?.rate ?? 1;

  const player = useAudioPlayer(audioUri ? { uri: audioUri } : null, { updateInterval: 100 });

  const [time] = useState(() => createTicker(0));
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState<LoopRange>(NO_LOOP);
  const [countInDisplay, setCountInDisplay] = useState<number | null>(null);

  const rateRef = useLatest(rate);
  const countdownRef = useLatest(countdownSec);
  const loopRef = useLatest(loop);
  const frame = useRef<number | null>(null);
  const clockStart = useRef({ wall: 0, at: 0 });
  const countTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrubTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 음원 위치를 옮기는 중이면 그 번호 (0 = 아님). 끝날 때까지 음원이 알려 주는 옛 위치를 쓰지 않는다 */
  const moving = useRef(0);
  const moveNo = useRef(0);
  /** 옮겨 두고 아직 틀지 않은 음원 위치 (같은 자리면 다시 옮기지 않는다) */
  const parked = useRef<number | null>(null);
  /** 음원이 끝까지 나왔다 */
  const ended = useRef(false);
  /** 재생 시작 번호. 위치를 옮기는 동안 멈추거나 다시 끌면 번호가 바뀌어, 늦게 끝난 쪽이 소리를 틀지 않는다 */
  const startNo = useRef(0);
  /** 재생을 눌렀지만 아직 소리가 나오기 전 (음원 불러오기 · 시작 준비) */
  const [waiting, setWaiting] = useState(false);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 음원을 불러오는 중에 눌렀으면, 준비되는 대로 틀 방법 (웹 pendingPlayRef) */
  const pending = useRef<"play" | "now" | null>(null);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // 안드로이드는 위치를 옮길 때마다 잠깐 isLoaded 가 꺼진다. 한 번 준비된 음원은 계속 준비된 것으로 본다
  // (그러지 않으면 그 사이 끝 시각이 대형 길이로 줄어 재생 위치가 거기에 걸린다)
  const [loaded, setLoaded] = useState<{ uri: string; durationMs: number } | null>(null);
  // 오류 소식은 한 번 왔다가 다음 상태에서 바로 지워진다 → 어느 음원이 실패했는지 적어 둔다. 한 번이라도 열린 음원은 실패로 보지 않는다
  const [failed, setFailed] = useState<string | null>(null);
  const audioState: AudioState = !audioUri ? (options?.fetching ? "loading" : "none") : loaded?.uri === audioUri ? "ready" : failed === audioUri ? "error" : "loading";

  // 음원을 바꾸면 플레이어도 새로 생기므로 볼륨을 다시 넣는다
  useEffect(() => {
    tune(player, { volume, muted: musicOff });
  }, [player, volume, musicOff]);

  useEffect(() => {
    ended.current = false;
    moving.current = 0;
    parked.current = null;
    if (!audioUri) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const learn = (sec: number) => {
      const durationMs = Number.isFinite(sec) ? sec * 1000 : 0;
      setLoaded((prev) =>
        prev?.uri === audioUri && (durationMs <= 0 || prev.durationMs === durationMs) ? prev : { uri: audioUri, durationMs },
      );
    };
    const fail = () => {
      if (timer) clearTimeout(timer);
      setFailed(audioUri);
    };
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (s.didJustFinish) ended.current = true;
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
  }, [audioUri, player]);

  const audioReady = audioState === "ready";
  const audioDurationMs = audioReady && loaded ? loaded.durationMs : 0;
  const endMs = Math.max(formationsEndMs, audioDurationMs, audioUri ? 0 : (options?.tailMs ?? 0));
  const endRef = useLatest(endMs);
  /** 음원 끝 (음원이 없거나 길이를 모르면 Infinity) */
  const audioEndRef = useLatest(audioDurationMs > 0 ? audioDurationMs : Infinity);

  const clicks = useClickPlayer({ grid, metronome, rate, endMs, level: clickVolume });
  const beatRef = useLatest({ grid, metronome, countInBeats, rate });
  /** 박자로 세는 중이면 그 계획 */
  const countIn = useRef<CountInPlan | null>(null);
  const lastCount = useRef<number | null>(null);
  /** 재생기들이 틀 준비를 하는 중 (그동안 시계는 멈춰 둔다) */
  const holding = useRef(false);

  /** 앱 안 시계의 곡 시각 */
  const innerNow = useCallback(() => clockStart.current.at + (Date.now() - clockStart.current.wall) * rateRef.current, [rateRef]);
  /** 재생기가 말하는 지금 곡 시각. 박 소리를 맞출 때처럼 정확해야 할 때만 쓴다 (안드로이드는 물을 때마다 잠깐 멈춘다) */
  const heardNow = useCallback(() => (audioReady ? player.currentTime * 1000 : innerNow()), [audioReady, innerNow, player]);
  const songClock = useMemo(() => createSongClock(() => player.currentTime * 1000), [player]);
  /** 지금 곡 시각 (재생 중) */
  const songNow = useCallback(
    () => (audioReady ? songClock.read(rateRef.current) : innerNow()),
    [audioReady, innerNow, rateRef, songClock],
  );

  const songNowRef = useLatest(songNow);
  const audioReadyRef = useLatest(audioReady);
  const clock = useMemo<PlaybackClock>(() => {
    const running = () => frame.current != null && !holding.current && !moving.current;
    return {
      running,
      now: () => (running() ? songNowRef.current() : time.get()),
      nudge: (ms) => {
        if (!running() || audioReadyRef.current || beatRef.current.metronome || countIn.current) return false;
        clockStart.current.at += ms;
        return true;
      },
    };
  }, [audioReadyRef, beatRef, songNowRef, time]);

  /** 앱 안 시계를 조금 옮긴다 */
  const nudgeClock = useCallback((ms: number) => {
    clockStart.current.at += ms;
  }, []);

  /** 재생 중에 박 소리 설정이 바뀌었을 때: 새 박 소리로 끼어들거나 끈다 */
  const rejoinClicks = useCallback(() => {
    if (beatRef.current.metronome || countIn.current) clicks.join(heardNow, countIn.current).catch(() => {});
    else clicks.stop();
  }, [beatRef, clicks, heardNow]);

  const stopFrame = useCallback(() => {
    startNo.current += 1;
    holding.current = false;
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = null;
    setWaiting(false);
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
    clicks.stop();
  }, [clicks]);

  const cancelCountIn = useCallback(() => {
    countIn.current = null;
    setCountInDisplay(null);
    if (!countTimer.current) return;
    clearTimeout(countTimer.current);
    countTimer.current = null;
    clicks.stopCount();
  }, [clicks]);

  const pause = useCallback(() => {
    pending.current = null;
    cancelCountIn();
    if (scrubTimer.current) clearTimeout(scrubTimer.current);
    scrubTimer.current = null;
    stopFrame();
    if (audioReady) player.pause();
    setPlaying(false);
  }, [audioReady, cancelCountIn, player, stopFrame]);

  /** 음원 위치 옮기기. 다 옮기면 끝난다 */
  const moveAudio = useCallback(
    (ms: number) => {
      moveNo.current += 1;
      const no = moveNo.current;
      moving.current = no;
      ended.current = false;
      parked.current = null;
      const done = () => {
        if (moving.current !== no) return;
        moving.current = 0;
        parked.current = ms;
        songClock.reset();
      };
      // 허용 오차 0: iOS 는 주지 않으면 가까운 자리로 대충 옮겨 박이 어긋난다
      return player.seekTo(ms / 1000, 0, 0).then(done, done);
    },
    [player, songClock],
  );
  const playAudio = useCallback(() => {
    songClock.reset();
    player.play();
  }, [player, songClock]);

  /** 위치만 옮긴다. 대형을 막 늘렸으면 endMs 는 아직 옛 길이라 여기서 끝을 자르지 않는다 */
  const seek = useCallback(
    (ms: number) => {
      const t = Math.max(0, ms);
      time.set(t);
      clockStart.current = { wall: Date.now(), at: t };
      if (audioReady) void moveAudio(t);
    },
    [audioReady, moveAudio, time],
  );

  /** 재생기를 모두 그 위치에 준비시킨 뒤 한꺼번에 튼다 */
  const tickRef = useRef(() => {});
  const startAt = useCallback(
    async (start: number, plan: CountInPlan | null) => {
      time.set(start);
      stopFrame();
      const no = startNo.current;
      holding.current = true;
      slowTimer.current = setTimeout(() => setWaiting(true), SLOW_START_MS);
      countIn.current = plan;
      lastCount.current = null;
      setPlaying(true);
      frame.current = requestAnimationFrame(tickRef.current);

      const before = beatRef.current;
      const withClicks = before.metronome || plan != null;
      const ready: Promise<unknown>[] = [];
      if (audioReady) {
        player.pause();
        player.setPlaybackRate(rateRef.current, "high");
        const moved = parked.current === start ? Promise.resolve() : moveAudio(start);
        ready.push(moved.then(() => (withClicks ? untilReady(player) : undefined)));
      }
      // 박 소리를 못 만들어도 재생은 된다
      if (withClicks) ready.push(clicks.prepare(start, plan).catch(() => {}));
      await Promise.all(ready);
      if (startNo.current !== no) return;
      parked.current = null;
      if (withClicks) clicks.start();
      if (audioReady) playAudio();
      let from = start;
      if (withClicks && !audioReady) {
        from = Math.max(start, await clicks.sounding().catch(() => start));
        if (startNo.current !== no) return;
      }
      clockStart.current = { wall: Date.now(), at: from };
      holding.current = false;
      if (slowTimer.current) clearTimeout(slowTimer.current);
      slowTimer.current = null;
      setWaiting(false);
      // 준비하는 사이 설정이 바뀌었다 (들어보기는 메트로놈을 켜면서 바로 튼다)
      const after = beatRef.current;
      if (after.grid !== before.grid || after.metronome !== before.metronome || after.rate !== before.rate) rejoinClicks();
    },
    [audioReady, beatRef, clicks, moveAudio, playAudio, player, rateRef, rejoinClicks, stopFrame, time],
  );

  /** 초로 세는 시작 카운트: 멈춘 채 세고 끝나면 start 부터 (웹 countBySeconds) */
  const countBySeconds = useCallback(
    async (start: number) => {
      // 초로 셀 때는 5·6·7·8 이 없다: 4초로 센다
      const option = countdownRef.current === COUNT_5678 ? 4 : countdownRef.current;
      const total = countInLength(option);
      stopFrame();
      const no = startNo.current;
      // 반복 구간 끝에서 다시 셀 때는 음악이 나오는 중이다
      if (audioReady) player.pause();
      setPlaying(false);
      seek(start);
      setCountInDisplay(countInNumber(option, 0));
      // 소리가 나오기 시작하면 그때부터 1초씩. 세는 동안 박 소리도 준비해 둔다
      countTimer.current = setTimeout(() => {}, 0);
      const sounded = await clicks.startCount(total).catch(() => 0);
      if (startNo.current !== no || !countTimer.current) return;
      const t0 = Date.now() - sounded;
      if (beatRef.current.metronome) clicks.prepare(start, null).catch(() => {});
      let k = 0;
      const next = () => {
        k += 1;
        if (k >= total) {
          countTimer.current = null;
          setCountInDisplay(null);
          void startAt(start, null);
          return;
        }
        setCountInDisplay(countInNumber(option, k));
        countTimer.current = setTimeout(next, t0 + (k + 1) * 1000 - Date.now());
      };
      countTimer.current = setTimeout(next, t0 + 1000 - Date.now());
    },
    [audioReady, beatRef, clicks, countdownRef, player, seek, startAt, stopFrame],
  );

  /** start 부터 시작 카운트를 세고 튼다. 안 세면 false */
  const startCounted = useCallback(
    (start: number) => {
      if (countdownRef.current <= 0) return false;
      const { grid: g, countInBeats: byBeat } = beatRef.current;
      const plan = byBeat ? planCountIn({ grid: g, startAt: start, endMs: endRef.current, option: countdownRef.current }) : null;
      if (plan) void startAt(plan.from, plan.countIn);
      else void countBySeconds(start);
      return true;
    },
    [beatRef, countBySeconds, countdownRef, endRef, startAt],
  );

  const tick = useCallback(() => {
    if (holding.current || (audioReady && moving.current)) {
      frame.current = requestAnimationFrame(tickRef.current);
      return;
    }
    let t = Math.min(songNow(), audioReady ? audioEndRef.current : Infinity);

    // 박자로 세는 중: 실제 재생 시각으로 센다
    const plan = countIn.current;
    if (plan) {
      const g = beatRef.current.grid;
      if (!g || t >= plan.until - 15) {
        countIn.current = null;
        setCountInDisplay(null);
      } else {
        const index = gridIndexAt(t, g);
        if (index !== lastCount.current && index >= plan.first) {
          lastCount.current = index;
          // 5·6·7·8 이면 박 위치와 상관없이 5부터, 아니면 8카운트 안의 박 번호
          if (index > plan.go) setCountInDisplay(null);
          else setCountInDisplay(plan.fixed ? countInNumber(plan.option, index - plan.first + plan.skip) : gridCount(index, g).beat);
        }
      }
    }
    clicks.follow(heardNow, audioReady ? undefined : nudgeClock);

    // 옮기기 전에 끝난 소식이 늦게 오기도 해서 위치도 같이 본다
    const audioEnded = audioReady && ended.current && (audioEndRef.current === Infinity || t >= audioEndRef.current - 1000);
    const L = activeLoop(loopRef.current, endRef.current);
    if (L && (t >= L.end || t >= endRef.current || audioEnded)) {
      // 시작 카운트를 켜 뒀으면 되돌 때도 센다
      if (startCounted(L.start)) return;
      if (beatRef.current.metronome) {
        void startAt(L.start, null);
        return;
      }
      time.set(L.start);
      if (audioReady) {
        const no = startNo.current;
        // 끝까지 나온 음원은 멈춰 있으니 옮긴 뒤 다시 튼다
        void moveAudio(L.start).then(() => {
          if (startNo.current !== no) return;
          parked.current = null;
          playAudio();
        });
      } else {
        clockStart.current = { wall: Date.now(), at: L.start };
      }
      frame.current = requestAnimationFrame(tickRef.current);
      return;
    }

    // 음원이 대형보다 짧아도 음원이 끝나면 멈춘다 (웹과 같게)
    if (t >= endRef.current || audioEnded) {
      if (audioEnded && audioEndRef.current < Infinity) t = audioEndRef.current;
      t = Math.min(t, endRef.current);
      time.set(t);
      stopFrame();
      if (audioReady) player.pause();
      setPlaying(false);
      return;
    }
    time.set(t);
    frame.current = requestAnimationFrame(tickRef.current);
  }, [
    audioEndRef,
    audioReady,
    beatRef,
    clicks,
    endRef,
    heardNow,
    loopRef,
    moveAudio,
    nudgeClock,
    playAudio,
    player,
    songNow,
    startAt,
    startCounted,
    stopFrame,
    time,
  ]);
  useLayoutEffect(() => {
    tickRef.current = tick;
  });

  /** 재생 버튼을 눌렀을 때 시작할 자리: 끝이면 처음, 반복 구간 밖이면 반복 시작 */
  const startPoint = useCallback(() => {
    const t = time.get();
    return loopStartPoint(t >= audioEndRef.current - 50 ? 0 : t, loopRef.current, endRef.current);
  }, [audioEndRef, endRef, loopRef, time]);

  const audioLoading = audioState === "loading";
  const play = useCallback(() => {
    // 음원 없이 먼저 달리다 끊기지 않게, 불러오는 중이면 기다렸다가 튼다
    if (audioLoading) {
      pending.current = "play";
      setWaiting(true);
      return;
    }
    cancelCountIn();
    const start = startPoint();
    if (!startCounted(start)) void startAt(start, null);
  }, [audioLoading, cancelCountIn, startAt, startCounted, startPoint]);

  /** 카운트 없이 지금 위치부터 바로 (박 맞추기 들어보기) */
  const playNow = useCallback(() => {
    if (audioLoading) {
      pending.current = "now";
      setWaiting(true);
      return;
    }
    cancelCountIn();
    void startAt(startPoint(), null);
  }, [audioLoading, cancelCountIn, startAt, startPoint]);

  // 기다리던 음원이 준비되면 (또는 못 불러오면 대형만) 그때 튼다
  useEffect(() => {
    const how = pending.current;
    if (audioLoading || !how) return;
    pending.current = null;
    setWaiting(false);
    if (how === "play") play();
    else playNow();
  }, [audioLoading, play, playNow]);

  // 재생 중에 박 소리를 켜고 끄거나 템포 · 배속 · 곡 길이가 바뀌면: 새 박 소리로 끼어든다.
  // 멈춰 있으면 바로 틀 수 있게 미리 만들어 둔다
  useEffect(() => {
    if (frame.current != null && !holding.current) {
      rejoinClicks();
      return undefined;
    }
    if (!metronome) return undefined;
    const t = setTimeout(() => {
      if (frame.current == null) clicks.load(0, null).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [clicks, endMs, grid, metronome, rate, rejoinClicks]);

  // 초로 세는 카운트 소리도 미리 만들어 둔다
  useEffect(() => {
    if (countdownSec > 0 && !(grid && countInBeats)) clicks.loadCount(countInLength(countdownSec)).catch(() => {});
  }, [clicks, countInBeats, countdownSec, grid]);

  /**
   * 재생 중에 끌어 옮기기 (웹 handleScrub): 옮기는 동안은 소리를 멈춰 두고, 손을 멈추면 새 위치에서 이어 튼다.
   * 멈춰 있을 때는 위치만 옮긴다.
   */
  const scrub = useCallback(
    (ms: number) => {
      cancelCountIn();
      if (frame.current != null || scrubTimer.current) {
        stopFrame();
        if (audioReady) player.pause();
        if (scrubTimer.current) clearTimeout(scrubTimer.current);
        scrubTimer.current = setTimeout(() => {
          scrubTimer.current = null;
          // 웹처럼 놓은 자리에서 그대로 (반복 구간을 따지지 않는다)
          if (time.get() >= Math.min(endRef.current, audioEndRef.current)) setPlaying(false);
          else void startAt(time.get(), null);
        }, SCRUB_RESUME_MS);
      }
      seek(Math.min(ms, endRef.current));
    },
    [audioEndRef, audioReady, cancelCountIn, endRef, player, seek, startAt, stopFrame, time],
  );

  // 배속을 바꾸면 앱 안 시계는 지금 위치에서 다시 재고, 음원은 속도만 바꾼다 (음원을 바꿨을 때도 다시 넣는다)
  useEffect(() => {
    clockStart.current = { wall: Date.now(), at: time.get() };
    if (!audioReady) return;
    tune(player, { shouldCorrectPitch: true });
    player.setPlaybackRate(rate, "high");
    if (frame.current != null) songClock.read(rate);
  }, [audioReady, player, rate, songClock, time]);

  const setLoopPoint = useCallback(
    (which: "start" | "end") => {
      const at = time.get();
      setLoop((prev) => withLoopPoint(prev, which, at));
    },
    [time],
  );
  const setLoopOn = useCallback((on: boolean) => setLoop((prev) => withLoopOn(prev, on)), []);
  const clearLoop = useCallback(() => setLoop(NO_LOOP), []);

  useEffect(
    () => () => {
      if (scrubTimer.current) clearTimeout(scrubTimer.current);
      // 화면을 떠날 때는 재생기가 먼저 정리돼 있어, 멈추라고 하면 오류가 난다
      try {
        stopFrame();
      } catch {
        /* ignore */
      }
      try {
        cancelCountIn();
      } catch {
        /* ignore */
      }
    },
    [cancelCountIn, stopFrame],
  );

  return {
    /** 재생 위치 (ms) */
    time,
    clock,
    playing,
    counting: countInDisplay != null,
    waiting,
    countInDisplay,
    play,
    playNow,
    pause,
    cancelCountIn,
    seek,
    scrub,
    endMs,
    audioState,
    loop,
    setLoopPoint,
    setLoopOn,
    clearLoop,
  };
}
