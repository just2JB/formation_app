import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import type { TempoGrid } from "@/components/BeatWave";
import { planCountIn } from "@/model/clickTrack";
import { COUNT_5678, countInLength, countInNumber, gridCount, gridIndexAt } from "@/model/formationModel";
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
export type LoopRange = { start: number | null; end: number | null; on: boolean };

/** 켜져 있고 두 점이 다 있으며 곡 안에서 시작하는 반복 (웹 isLoopActive) */
function activeLoop(loop: LoopRange, endMs: number): { start: number; end: number } | null {
  return loop.on && loop.start != null && loop.end != null && loop.start < endMs ? { start: loop.start, end: loop.end } : null;
}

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

/** 반복 구간의 가장 짧은 길이 (웹 MIN_LOOP_MS) */
const MIN_LOOP_MS = 500;
/** 재생기를 준비하는 데 이보다 오래 걸리면 버튼에 준비 중 표시 (금방 끝나면 깜빡이지 않게) */
const SLOW_START_MS = 250;
/** 끌어 옮기던 손이 이만큼 멈추면 다시 튼다 (웹과 같게) */
const SCRUB_RESUME_MS = 180;
/** 음원이 열렸는지 재생기에 묻는 간격 */
const OPEN_LOOK_MS = 100;

/**
 * 재생 시계. 로컬 음원 URI가 있으면 음원 위치가 시계, 없으면 앱 안 시계.
 * 배속(피치 유지) · 구간 반복(A-B) · 메트로놈 · 재생 전 카운트인(초 / 박자 · 4/8/5·6·7·8) 지원.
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

  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState<LoopRange>({ start: null, end: null, on: false });
  const [countInDisplay, setCountInDisplay] = useState<number | null>(null);

  const timeRef = useRef(0);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const countdownRef = useRef(countdownSec);
  countdownRef.current = countdownSec;
  const loopRef = useRef(loop);
  loopRef.current = loop;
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
    player.volume = volume;
    player.muted = musicOff;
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
  const endRef = useRef(endMs);
  endRef.current = endMs;
  /** 음원 끝 (음원이 없거나 길이를 모르면 Infinity) */
  const audioEndRef = useRef(Infinity);
  audioEndRef.current = audioDurationMs > 0 ? audioDurationMs : Infinity;

  const clicks = useClickPlayer({ grid, metronome, rate, endMs, level: clickVolume });
  const beat = useRef({ grid, metronome, countInBeats, rate });
  beat.current = { grid, metronome, countInBeats, rate };
  /** 박자로 세는 중이면 그 계획 */
  const countIn = useRef<CountInPlan | null>(null);
  const lastCount = useRef<number | null>(null);
  /** 재생기들이 틀 준비를 하는 중 (그동안 시계는 멈춰 둔다) */
  const holding = useRef(false);

  /** 지금 곡 시각 (재생 중) */
  const songNow = useCallback(
    () => (audioReady ? player.currentTime * 1000 : clockStart.current.at + (Date.now() - clockStart.current.wall) * rateRef.current),
    [audioReady, player],
  );

  const songNowRef = useRef(songNow);
  songNowRef.current = songNow;
  const audioReadyRef = useRef(audioReady);
  audioReadyRef.current = audioReady;
  const clock = useMemo<PlaybackClock>(() => {
    const running = () => frame.current != null && !holding.current && !moving.current;
    return {
      running,
      now: () => (running() ? songNowRef.current() : timeRef.current),
      nudge: (ms) => {
        if (!running() || audioReadyRef.current || beat.current.metronome || countIn.current) return false;
        clockStart.current.at += ms;
        return true;
      },
    };
  }, []);

  /** 앱 안 시계를 조금 옮긴다 */
  const nudgeClock = useCallback((ms: number) => {
    clockStart.current.at += ms;
  }, []);

  /** 재생 중에 박 소리 설정이 바뀌었을 때: 새 박 소리로 끼어들거나 끈다 */
  const rejoinClicks = useCallback(() => {
    if (beat.current.metronome || countIn.current) clicks.join(songNow, countIn.current).catch(() => {});
    else clicks.stop();
  }, [clicks, songNow]);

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
      };
      // 허용 오차 0: iOS 는 주지 않으면 가까운 자리로 대충 옮겨 박이 어긋난다
      return player.seekTo(ms / 1000, 0, 0).then(done, done);
    },
    [player],
  );

  const seek = useCallback(
    (ms: number) => {
      const t = Math.min(Math.max(0, ms), endRef.current);
      timeRef.current = t;
      setTimeMs(t);
      clockStart.current = { wall: Date.now(), at: t };
      if (audioReady) void moveAudio(t);
    },
    [audioReady, moveAudio],
  );

  /** 재생기를 모두 그 위치에 준비시킨 뒤 한꺼번에 튼다 */
  const tickRef = useRef(() => {});
  const startAt = useCallback(
    async (start: number, plan: CountInPlan | null) => {
      timeRef.current = start;
      setTimeMs(start);
      stopFrame();
      const no = startNo.current;
      holding.current = true;
      slowTimer.current = setTimeout(() => setWaiting(true), SLOW_START_MS);
      countIn.current = plan;
      lastCount.current = null;
      setPlaying(true);
      frame.current = requestAnimationFrame(tickRef.current);

      const before = beat.current;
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
      if (audioReady) player.play();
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
      const after = beat.current;
      if (after.grid !== before.grid || after.metronome !== before.metronome || after.rate !== before.rate) rejoinClicks();
    },
    [audioReady, clicks, moveAudio, player, rejoinClicks, stopFrame],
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
      if (beat.current.metronome) clicks.prepare(start, null).catch(() => {});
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
    [audioReady, clicks, player, seek, startAt, stopFrame],
  );

  /** start 부터 시작 카운트를 세고 튼다. 안 세면 false */
  const startCounted = useCallback(
    (start: number) => {
      if (countdownRef.current <= 0) return false;
      const { grid: g, countInBeats: byBeat } = beat.current;
      const plan = byBeat ? planCountIn({ grid: g, startAt: start, endMs: endRef.current, option: countdownRef.current }) : null;
      if (plan) void startAt(plan.from, plan.countIn);
      else void countBySeconds(start);
      return true;
    },
    [countBySeconds, startAt],
  );

  const tick = useCallback(() => {
    if (holding.current || (audioReady && moving.current)) {
      frame.current = requestAnimationFrame(tick);
      return;
    }
    let t = songNow();

    // 박자로 세는 중: 실제 재생 시각으로 센다
    const plan = countIn.current;
    if (plan) {
      const g = beat.current.grid;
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
    clicks.follow(songNow, audioReady ? undefined : nudgeClock);

    // 옮기기 전에 끝난 소식이 늦게 오기도 해서 위치도 같이 본다
    const audioEnded = audioReady && ended.current && (audioEndRef.current === Infinity || t >= audioEndRef.current - 1000);
    const L = activeLoop(loopRef.current, endRef.current);
    if (L && (t >= L.end || t >= endRef.current || audioEnded)) {
      // 시작 카운트를 켜 뒀으면 되돌 때도 센다
      if (startCounted(L.start)) return;
      if (beat.current.metronome) {
        void startAt(L.start, null);
        return;
      }
      timeRef.current = L.start;
      setTimeMs(L.start);
      if (audioReady) {
        const no = startNo.current;
        // 끝까지 나온 음원은 멈춰 있으니 옮긴 뒤 다시 튼다
        void moveAudio(L.start).then(() => {
          if (startNo.current !== no) return;
          parked.current = null;
          player.play();
        });
      } else {
        clockStart.current = { wall: Date.now(), at: L.start };
      }
      frame.current = requestAnimationFrame(tick);
      return;
    }

    // 음원이 대형보다 짧아도 음원이 끝나면 멈춘다 (웹과 같게)
    if (t >= endRef.current || audioEnded) {
      t = Math.min(t, endRef.current);
      timeRef.current = t;
      setTimeMs(t);
      stopFrame();
      if (audioReady) player.pause();
      setPlaying(false);
      return;
    }
    timeRef.current = t;
    setTimeMs(t);
    frame.current = requestAnimationFrame(tick);
  }, [audioReady, clicks, moveAudio, nudgeClock, player, songNow, startAt, startCounted, stopFrame]);
  tickRef.current = tick;

  /** 재생 버튼을 눌렀을 때 시작할 자리: 끝이면 처음, 반복 구간 밖이면 반복 시작 */
  const startPoint = useCallback(() => {
    const t = timeRef.current;
    const start = t >= Math.min(endRef.current, audioEndRef.current) - 50 ? 0 : t;
    const L = activeLoop(loopRef.current, endRef.current);
    return L && (start < L.start || start >= L.end) ? L.start : start;
  }, []);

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
          if (timeRef.current >= Math.min(endRef.current, audioEndRef.current)) setPlaying(false);
          else void startAt(timeRef.current, null);
        }, SCRUB_RESUME_MS);
      }
      seek(ms);
    },
    [audioReady, cancelCountIn, player, seek, startAt, stopFrame],
  );

  // 배속을 바꾸면 앱 안 시계는 지금 위치에서 다시 재고, 음원은 속도만 바꾼다 (음원을 바꿨을 때도 다시 넣는다)
  useEffect(() => {
    clockStart.current = { wall: Date.now(), at: timeRef.current };
    if (!audioReady) return;
    try {
      player.shouldCorrectPitch = true;
    } catch {
      /* ignore */
    }
    player.setPlaybackRate(rate, "high");
  }, [audioReady, player, rate]);

  const setLoopPoint = useCallback((which: "start" | "end") => {
    const point = Math.round(timeRef.current);
    // 웹 setLoopPoint: 너무 가깝거나 뒤바뀌면 반대쪽 점을 지운다
    setLoop((prev) => {
      let { start, end } = prev;
      if (which === "start") {
        start = point;
        if (end != null && end < point + MIN_LOOP_MS) end = null;
      } else {
        end = point;
        if (start != null && start > point - MIN_LOOP_MS) start = null;
        if (end < MIN_LOOP_MS) end = null;
      }
      const ready = start != null && end != null;
      const wasReady = prev.start != null && prev.end != null;
      // 두 점이 처음 다 찍히면 바로 반복을 켠다
      return { start, end, on: ready && (prev.on || !wasReady) };
    });
  }, []);

  const setLoopOn = useCallback((on: boolean) => {
    setLoop((prev) => ({ ...prev, on: on && prev.start != null && prev.end != null }));
  }, []);

  const clearLoop = useCallback(() => {
    setLoop({ start: null, end: null, on: false });
  }, []);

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
    timeMs,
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
