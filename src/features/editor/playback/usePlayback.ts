import { setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLatest } from "@/lib/hooks/useLatest";
import { countInAt, countInDone, countInSeconds, planCountIn } from "@/model/countIn";
import { countInLength, countInNumber } from "@/model/formationModel";
import { NO_LOOP, activeLoop, loopStartPoint, withLoopOn, withLoopPoint, type LoopRange } from "@/model/loop";
import { createHeardLine } from "@/model/soundSync";
import { createTicker } from "@/model/ticker";
import type { TempoGrid } from "@/model/types";
import { untilReady, type CountInPlan } from "./clickPlayer";
import { useClickPlayer } from "./useClickPlayer";
import { useSong } from "./useSong";

export type Playback = ReturnType<typeof usePlayback>;

type SongTime = {
  /** 지금 곡 시각 (ms) */
  now: () => number;
  /** 곡이 실제로 흐르는 중 (준비 · 시작 카운트 · 위치 옮기는 동안은 거짓) */
  running: () => boolean;
};
/** 재생 프레임마다 다시 그리지 않고 지금 곡 위치를 볼 때 (영상이 따라가기) */
export type PlaybackClock = SongTime & {
  /** 소리 쪽 시각: 소리 싱크를 맞췄으면 화면보다 그만큼 앞선다. 소리를 내는 영상은 이쪽을 따라간다 */
  sound: SongTime & {
    /** 앱 안 시계로 가는 중이면 ms 만큼 옮기고 참. 음원이나 박 소리가 시계를 정하는 중이면 거짓 */
    nudge: (ms: number) => boolean;
  };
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
  /** 소리 싱크 (ms): + 면 소리를 앞당긴다 (model/soundSync.js) */
  soundSync?: number;
  /** 음원이 없을 때 여기까지는 재생한다 (같이 보는 영상의 끝) */
  tailMs?: number;
  /** 음원이 있는데 파일을 아직 받는 중 (클라우드 대형): 재생을 누르면 받을 때까지 기다린다 */
  fetching?: boolean;
};

/** 재생기를 준비하는 데 이보다 오래 걸리면 버튼에 준비 중 표시 (금방 끝나면 깜빡이지 않게) */
const SLOW_START_MS = 250;
/** 끌어 옮기던 손이 이만큼 멈추면 다시 튼다 (웹과 같게) */
const SCRUB_RESUME_MS = 180;

/**
 * 재생 시계. 로컬 음원 URI가 있으면 음원 위치가 시계, 없으면 앱 안 시계.
 * 배속(피치 유지) · 구간 반복(A-B) · 메트로놈 · 재생 전 카운트인(초 / 박자 · 4/8/5·6·7·8) 지원.
 *
 * 소리와 화면을 나눠서 본다. 소리 쪽(advance)은 재생기를 틀고 되돌리고 멈추면서 위치를 line 에 적고,
 * 화면 쪽(draw)은 그 소리가 들리는 때에 맞춰 line 에서 꺼내 보인다 (소리 싱크, model/soundSync.js).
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
  const rate = options?.rate ?? 1;

  const {
    song,
    state: audioState,
    durationMs: audioDurationMs,
  } = useSong(audioUri, { volume: options?.volume ?? 1, muted: musicOff, fetching: options?.fetching ?? false });
  const audioReady = audioState === "ready";

  const [time] = useState(() => createTicker(0));
  const [line] = useState(() => createHeardLine<CountInPlan>());
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState<LoopRange>(NO_LOOP);
  const [countInDisplay, setCountInDisplay] = useState<number | null>(null);

  const rateRef = useLatest(rate);
  const lateRef = useLatest(options?.soundSync ?? 0);
  const countdownRef = useLatest(countdownSec);
  const loopRef = useLatest(loop);
  const frame = useRef<number | null>(null);
  /** 음원이 없을 때의 앱 안 시계 */
  const clockStart = useRef({ wall: 0, at: 0 });
  const scrubTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 재생 시작 번호. 위치를 옮기는 동안 멈추거나 다시 끌면 번호가 바뀌어, 늦게 끝난 쪽이 소리를 틀지 않는다 */
  const startNo = useRef(0);
  /** 재생을 눌렀지만 아직 소리가 나오기 전 (음원 불러오기 · 시작 준비) */
  const [waiting, setWaiting] = useState(false);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 음원을 불러오는 중에 눌렀으면, 준비되는 대로 틀 방법 */
  const pending = useRef<"play" | "now" | null>(null);

  /** 재생기들이 틀 준비를 하는 중 (그동안 시계는 멈춰 둔다) */
  const holding = useRef(false);
  /** 초로 세는 중 · 그동안 할 일들 */
  const counting = useRef(false);
  const countTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 소리가 끝난 때. 화면은 마지막 소리가 들릴 때까지 더 간다 */
  const soundOver = useRef<number | null>(null);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  const endMs = Math.max(formationsEndMs, audioDurationMs, audioUri ? 0 : (options?.tailMs ?? 0));
  const endRef = useLatest(endMs);
  /** 음원 끝 (음원이 없거나 길이를 모르면 Infinity) */
  const audioEndRef = useLatest(audioDurationMs > 0 ? audioDurationMs : Infinity);

  const clicks = useClickPlayer({ grid, metronome, rate, endMs, level: clickVolume });
  const beatRef = useLatest({ grid, metronome, countInBeats, rate });

  /* ───────── 소리 쪽 시계 ───────── */

  /** 앱 안 시계의 곡 시각 */
  const innerNow = useCallback(() => clockStart.current.at + (Date.now() - clockStart.current.wall) * rateRef.current, [rateRef]);
  /** 재생기가 말하는 지금 곡 시각. 박 소리를 맞출 때만 쓴다 */
  const heardNow = useCallback(() => (audioReady ? song.heard() : innerNow()), [audioReady, innerNow, song]);
  /** 지금 곡 시각 (재생 중) */
  const songNow = useCallback(() => (audioReady ? song.now(rateRef.current) : innerNow()), [audioReady, innerNow, rateRef, song]);
  /** 앱 안 시계를 조금 옮긴다 */
  const nudgeClock = useCallback((ms: number) => {
    clockStart.current.at += ms;
  }, []);
  /** 재생하는 중 (틀 준비를 하거나 초로 세는 동안, 소리가 끝난 뒤는 아니다) */
  const live = useCallback(
    () => frame.current != null && !holding.current && !counting.current && soundOver.current == null,
    [],
  );
  const sounding = useCallback(() => live() && !song.moving(), [live, song]);
  /** 소리로 박자를 세는 중이면 그 계획 */
  const countIn = useCallback(() => {
    const plan = line.tag();
    return plan && !countInDone(plan, line.last()) ? plan : null;
  }, [line]);

  const latest = useLatest({ songNow, sounding, audioReady });
  const clock = useMemo<PlaybackClock>(
    () => ({
      running: () => frame.current != null && line.look(lateRef.current, rateRef.current).on,
      now: () => (frame.current != null ? line.look(lateRef.current, rateRef.current).at : time.get()),
      sound: {
        running: () => latest.current.sounding(),
        now: () => (latest.current.sounding() ? latest.current.songNow() : frame.current != null ? line.last() : time.get()),
        nudge: (ms) => {
          const { sounding: on, audioReady: byAudio } = latest.current;
          if (!on() || byAudio || beatRef.current.metronome || countIn()) return false;
          nudgeClock(ms);
          return true;
        },
      },
    }),
    [beatRef, countIn, lateRef, latest, line, nudgeClock, rateRef, time],
  );

  /** 재생 중에 박 소리 설정이 바뀌었을 때: 새 박 소리로 끼어들거나 끈다 */
  const rejoinClicks = useCallback(() => {
    if (beatRef.current.metronome || countIn()) clicks.join(heardNow, countIn()).catch(() => {});
    else clicks.stop();
  }, [beatRef, clicks, countIn, heardNow]);

  /* ───────── 멈추기 · 옮기기 ───────── */

  /** 소리 쪽 일을 그만둔다. 화면은 남은 소리를 마저 따라갈 수 있다 */
  const stopSound = useCallback(() => {
    startNo.current += 1;
    holding.current = false;
    soundOver.current = null;
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = null;
    setWaiting(false);
    clicks.stop();
  }, [clicks]);
  const stopDrawing = useCallback(() => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  /** 카운트 숫자. 프레임마다 불러도 바뀔 때만 다시 그린다 */
  const shownCount = useRef<number | null>(null);
  const showCount = useCallback((n: number | null) => {
    if (shownCount.current === n) return;
    shownCount.current = n;
    setCountInDisplay(n);
  }, []);
  const cancelCountIn = useCallback(() => {
    showCount(null);
    if (!counting.current) return;
    counting.current = false;
    countTimers.current.forEach(clearTimeout);
    countTimers.current = [];
    clicks.stopCount();
  }, [clicks, showCount]);

  const pause = useCallback(() => {
    pending.current = null;
    cancelCountIn();
    if (scrubTimer.current) clearTimeout(scrubTimer.current);
    scrubTimer.current = null;
    stopSound();
    stopDrawing();
    if (audioReady) song.pause();
    setPlaying(false);
  }, [audioReady, cancelCountIn, song, stopDrawing, stopSound]);

  /** 위치만 옮긴다. 대형을 막 늘렸으면 endMs 는 아직 옛 길이라 여기서 끝을 자르지 않는다 */
  const seek = useCallback(
    (ms: number) => {
      const t = Math.max(0, ms);
      line.start(t);
      time.set(t);
      clockStart.current = { wall: Date.now(), at: t };
      if (audioReady) void song.moveTo(t);
    },
    [audioReady, line, song, time],
  );

  /* ───────── 틀기 ───────── */

  const tickRef = useRef(() => {});
  const startDrawing = useCallback(() => {
    if (frame.current == null) frame.current = requestAnimationFrame(tickRef.current);
  }, []);

  /** 재생기를 모두 그 위치에 준비시킨 뒤 한꺼번에 튼다. again: 반복해서 되돌았다 */
  const startAt = useCallback(
    async (start: number, plan: CountInPlan | null, again = false) => {
      if (again) line.turn(start, plan);
      else {
        line.start(start, plan);
        time.set(start);
      }
      stopSound();
      const no = startNo.current;
      holding.current = true;
      slowTimer.current = setTimeout(() => setWaiting(true), SLOW_START_MS);
      setPlaying(true);
      startDrawing();

      const before = beatRef.current;
      const withClicks = before.metronome || plan != null;
      const ready: Promise<unknown>[] = [];
      if (audioReady) {
        song.pause();
        song.setRate(rateRef.current);
        ready.push(song.park(start).then(() => (withClicks ? untilReady(song.player) : undefined)));
      }
      // 박 소리를 못 만들어도 재생은 된다
      if (withClicks) ready.push(clicks.prepare(start, plan).catch(() => {}));
      await Promise.all(ready);
      if (startNo.current !== no) return;
      if (withClicks) clicks.start();
      if (audioReady) song.play();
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
    [audioReady, beatRef, clicks, line, rateRef, rejoinClicks, song, startDrawing, stopSound, time],
  );

  /** 초로 세는 시작 카운트: 멈춘 채 세고 끝나면 start 부터 */
  const countBySeconds = useCallback(
    async (start: number, again: boolean) => {
      const option = countInSeconds(countdownRef.current);
      const total = countInLength(option);
      stopSound();
      const no = startNo.current;
      counting.current = true;
      const at = (wall: number, run: () => void) => countTimers.current.push(setTimeout(run, wall - performance.now()));
      const show = () => {
        stopDrawing();
        setPlaying(false);
        time.set(start);
        showCount(countInNumber(option, 0));
      };
      // 반복 구간 끝에서 다시 셀 때는 음악이 나오는 중이다: 화면은 남은 소리가 다 들린 다음에 멈춘다
      if (audioReady) song.pause();
      if (again && lateRef.current > 0) {
        line.turn(start);
        clockStart.current = { wall: Date.now(), at: start };
        if (audioReady) void song.moveTo(start);
        at(performance.now() + lateRef.current, show);
      } else {
        seek(start);
        show();
      }
      // 소리가 나오기 시작하면 그때부터 1초씩. 세는 동안 박 소리도 준비해 둔다
      const sounded = await clicks.startCount(total).catch(() => 0);
      if (startNo.current !== no || !counting.current) return;
      const t0 = performance.now() - sounded;
      if (beatRef.current.metronome) clicks.prepare(start, null).catch(() => {});
      for (let k = 1; k < total; k += 1) at(t0 + k * 1000 + lateRef.current, () => showCount(countInNumber(option, k)));
      at(t0 + total * 1000, () => {
        counting.current = false;
        void startAt(start, null);
      });
    },
    [audioReady, beatRef, clicks, countdownRef, lateRef, line, seek, showCount, song, startAt, stopDrawing, stopSound, time],
  );

  /** start 부터 시작 카운트를 세고 튼다. 안 세면 false */
  const startCounted = useCallback(
    (start: number, again = false) => {
      if (countdownRef.current <= 0) return false;
      const { grid: g, countInBeats: byBeat } = beatRef.current;
      const plan = byBeat ? planCountIn({ grid: g, startAt: start, endMs: endRef.current, option: countdownRef.current }) : null;
      if (plan) void startAt(plan.from, plan.countIn, again);
      else void countBySeconds(start, again);
      return true;
    },
    [beatRef, countBySeconds, countdownRef, endRef, startAt],
  );

  /* ───────── 프레임마다 ───────── */

  /** 반복 구간 처음으로 */
  const loopBack = useCallback(
    (start: number) => {
      // 시작 카운트를 켜 뒀으면 되돌 때도 센다
      if (startCounted(start, true)) return;
      if (beatRef.current.metronome) {
        void startAt(start, null, true);
        return;
      }
      line.turn(start);
      clockStart.current = { wall: Date.now(), at: start };
      if (!audioReady) return;
      const no = startNo.current;
      // 끝까지 나온 음원은 멈춰 있으니 옮긴 뒤 다시 튼다
      void song.moveTo(start).then(() => {
        if (startNo.current === no) song.play();
      });
    },
    [audioReady, beatRef, line, song, startAt, startCounted],
  );

  /** 소리 쪽: 지금 위치를 적고, 반복 구간이나 곡의 끝에 닿았으면 되돌리거나 멈춘다 */
  const advance = useCallback(() => {
    const t = Math.min(songNow(), audioReady ? audioEndRef.current : Infinity);
    clicks.follow(heardNow, audioReady ? undefined : nudgeClock);

    // 옮기기 전에 끝난 소식이 늦게 오기도 해서 위치도 같이 본다
    const audioEnded = audioReady && song.ended() && (audioEndRef.current === Infinity || t >= audioEndRef.current - 1000);
    const range = activeLoop(loopRef.current, endRef.current);
    if (range && (t >= range.end || t >= endRef.current || audioEnded)) {
      line.note(Math.min(t, range.end));
      loopBack(range.start);
      return;
    }
    // 음원이 대형보다 짧아도 음원이 끝나면 멈춘다 (웹과 같게)
    if (t >= endRef.current || audioEnded) {
      line.note(Math.min(audioEnded && audioEndRef.current < Infinity ? audioEndRef.current : t, endRef.current));
      soundOver.current = performance.now();
      clicks.stop();
      if (audioReady) song.pause();
      return;
    }
    line.note(t);
  }, [audioEndRef, audioReady, clicks, endRef, heardNow, line, loopBack, loopRef, nudgeClock, song, songNow]);

  /** 화면 쪽: 지금 들리는 소리의 위치와 카운트 숫자 */
  const draw = useCallback(() => {
    if (soundOver.current != null && performance.now() - soundOver.current >= lateRef.current) {
      time.set(Math.min(line.last(), endRef.current));
      stopSound();
      stopDrawing();
      setPlaying(false);
      return;
    }
    const { at, on, tag: plan } = line.look(lateRef.current, rateRef.current);
    time.set(Math.min(at, endRef.current));
    // 틀 준비를 하는 동안은 보이던 숫자를 그대로 둔다
    if (!on) return;
    const g = beatRef.current.grid;
    showCount(plan && g && !countInDone(plan, at) ? countInAt(plan, at, g) : null);
  }, [beatRef, endRef, lateRef, line, rateRef, showCount, stopDrawing, stopSound, time]);

  const tick = useCallback(() => {
    frame.current = requestAnimationFrame(tickRef.current);
    if (sounding()) advance();
    draw();
  }, [advance, draw, sounding]);
  useLayoutEffect(() => {
    tickRef.current = tick;
  });

  /* ───────── 버튼 ───────── */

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

  /**
   * 재생 중에 끌어 옮기기: 옮기는 동안은 소리를 멈춰 두고, 손을 멈추면 새 위치에서 이어 튼다.
   * 멈춰 있을 때는 위치만 옮긴다.
   */
  const scrub = useCallback(
    (ms: number) => {
      cancelCountIn();
      if (frame.current != null || scrubTimer.current) {
        stopSound();
        stopDrawing();
        if (audioReady) song.pause();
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
    [audioEndRef, audioReady, cancelCountIn, endRef, seek, song, startAt, stopDrawing, stopSound, time],
  );

  const setLoopPoint = useCallback(
    (which: "start" | "end") => {
      const at = time.get();
      setLoop((prev) => withLoopPoint(prev, which, at));
    },
    [time],
  );
  const setLoopOn = useCallback((on: boolean) => setLoop((prev) => withLoopOn(prev, on)), []);
  const clearLoop = useCallback(() => setLoop(NO_LOOP), []);

  /* ───────── 재생 중에 설정이 바뀌면 ───────── */

  // 박 소리를 켜고 끄거나 템포 · 배속 · 곡 길이가 바뀌면: 새 박 소리로 끼어든다.
  // 멈춰 있으면 바로 틀 수 있게 미리 만들어 둔다
  useEffect(() => {
    if (live()) {
      rejoinClicks();
      return undefined;
    }
    if (!metronome) return undefined;
    const t = setTimeout(() => {
      if (frame.current == null) clicks.load(0, null).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [clicks, endMs, grid, live, metronome, rate, rejoinClicks]);

  // 초로 세는 카운트 소리도 미리 만들어 둔다
  useEffect(() => {
    if (countdownSec > 0 && !(grid && countInBeats)) clicks.loadCount(countInLength(countdownSec)).catch(() => {});
  }, [clicks, countInBeats, countdownSec, grid]);

  // 배속을 바꾸면 앱 안 시계는 지금 위치에서 다시 재고, 음원은 속도만 바꾼다 (음원을 바꿨을 때도 다시 넣는다)
  useEffect(() => {
    clockStart.current = { wall: Date.now(), at: line.last() };
    if (!audioReady) return;
    song.keepPitch();
    song.setRate(rate);
    if (frame.current != null) song.now(rate);
  }, [audioReady, line, rate, song]);

  useEffect(
    () => () => {
      if (scrubTimer.current) clearTimeout(scrubTimer.current);
      stopDrawing();
      // 화면을 떠날 때는 재생기가 먼저 정리돼 있어, 멈추라고 하면 오류가 난다
      try {
        stopSound();
      } catch {
        /* ignore */
      }
      try {
        cancelCountIn();
      } catch {
        /* ignore */
      }
    },
    [cancelCountIn, stopDrawing, stopSound],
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
