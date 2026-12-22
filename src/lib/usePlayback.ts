import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { COUNT_5678, beatLengthMs, countInLength, countInNumber } from "@/model/formationModel";

export type AudioState = "none" | "loading" | "ready" | "error";
export type LoopRange = { start: number | null; end: number | null; on: boolean };

/** 켜져 있고 두 점이 다 있으며 곡 안에서 시작하는 반복 (웹 isLoopActive) */
function activeLoop(loop: LoopRange, endMs: number): { start: number; end: number } | null {
  return loop.on && loop.start != null && loop.end != null && loop.start < endMs ? { start: loop.start, end: loop.end } : null;
}

type PlaybackOptions = {
  bpm?: number | null;
  countdownSec?: number;
  countInBeats?: boolean;
  /** 음악 볼륨 0~1 */
  volume?: number;
  /** 배속 (피치 유지) */
  rate?: number;
};

/** 반복 구간의 가장 짧은 길이 (웹 MIN_LOOP_MS) */
const MIN_LOOP_MS = 500;
/** 끌어 옮기던 손이 이만큼 멈추면 다시 튼다 (웹과 같게) */
const SCRUB_RESUME_MS = 180;

/**
 * 재생 시계. 로컬 음원 URI가 있으면 음원 위치가 시계, 없으면 앱 안 시계.
 * 배속(피치 유지) · 구간 반복(A-B) · 재생 전 카운트인(4/8/5·6·7·8) 지원.
 */
export function usePlayback(audioUri: string | null, formationsEndMs: number, options?: PlaybackOptions) {
  const bpm = options?.bpm ?? null;
  const countdownSec = options?.countdownSec ?? 0;
  const countInBeats = options?.countInBeats ?? true;
  const volume = options?.volume ?? 1;
  const rate = options?.rate ?? 1;

  const player = useAudioPlayer(audioUri ? { uri: audioUri } : null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);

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
  /** 음원이 끝까지 나왔다 */
  const ended = useRef(false);
  /** 재생 시작 번호. 위치를 옮기는 동안 멈추거나 다시 끌면 번호가 바뀌어, 늦게 끝난 쪽이 소리를 틀지 않는다 */
  const startNo = useRef(0);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // 안드로이드는 위치를 옮길 때마다 잠깐 isLoaded 가 꺼진다. 한 번 준비된 음원은 계속 준비된 것으로 본다
  // (그러지 않으면 그 사이 끝 시각이 대형 길이로 줄어 재생 위치가 거기에 걸린다)
  const [loaded, setLoaded] = useState<{ uri: string; durationMs: number } | null>(null);
  useEffect(() => {
    if (!audioUri || !status.isLoaded) return;
    try {
      player.shouldCorrectPitch = true;
    } catch {
      /* ignore */
    }
    const durationMs = Number.isFinite(status.duration) ? status.duration * 1000 : 0;
    setLoaded((prev) =>
      prev?.uri === audioUri && (durationMs <= 0 || prev.durationMs === durationMs) ? prev : { uri: audioUri, durationMs },
    );
  }, [audioUri, player, status.isLoaded, status.duration]);
  const audioState: AudioState = !audioUri ? "none" : loaded?.uri === audioUri ? "ready" : "loading";

  // 음원을 바꾸면 플레이어도 새로 생기므로 볼륨을 다시 넣는다
  useEffect(() => {
    player.volume = volume;
  }, [player, volume]);

  useEffect(() => {
    ended.current = false;
    moving.current = 0;
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (s.didJustFinish) ended.current = true;
    });
    return () => sub.remove();
  }, [player]);

  const audioReady = audioState === "ready";
  const audioDurationMs = audioReady && loaded ? loaded.durationMs : 0;
  const endMs = Math.max(formationsEndMs, audioDurationMs);
  const endRef = useRef(endMs);
  endRef.current = endMs;
  /** 음원 끝 (음원이 없거나 길이를 모르면 Infinity) */
  const audioEndRef = useRef(Infinity);
  audioEndRef.current = audioDurationMs > 0 ? audioDurationMs : Infinity;

  const stopFrame = useCallback(() => {
    startNo.current += 1;
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  const cancelCountIn = useCallback(() => {
    if (countTimer.current) {
      clearTimeout(countTimer.current);
      countTimer.current = null;
    }
    setCountInDisplay(null);
  }, []);

  const pause = useCallback(() => {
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
      const done = () => {
        if (moving.current === no) moving.current = 0;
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

  const playRef = useRef(() => {});
  const tick = useCallback(() => {
    let t: number;
    if (audioReady) {
      if (moving.current) {
        frame.current = requestAnimationFrame(tick);
        return;
      }
      t = player.currentTime * 1000;
    } else {
      const { wall, at } = clockStart.current;
      t = at + (Date.now() - wall) * rateRef.current;
    }

    // 옮기기 전에 끝난 소식이 늦게 오기도 해서 위치도 같이 본다
    const audioEnded = audioReady && ended.current && (audioEndRef.current === Infinity || t >= audioEndRef.current - 1000);
    const L = activeLoop(loopRef.current, endRef.current);
    if (L && (t >= L.end || t >= endRef.current || audioEnded)) {
      timeRef.current = L.start;
      setTimeMs(L.start);
      // 시작 카운트를 켜 뒀으면 되돌 때도 센다
      if (countdownRef.current > 0) {
        stopFrame();
        if (audioReady) {
          player.pause();
          void moveAudio(L.start);
        }
        setPlaying(false);
        playRef.current();
        return;
      }
      if (audioReady) {
        const no = startNo.current;
        // 끝까지 나온 음원은 멈춰 있으니 옮긴 뒤 다시 튼다
        void moveAudio(L.start).then(() => {
          if (startNo.current === no) player.play();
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
  }, [audioReady, moveAudio, player, stopFrame]);

  /** exact: 반복 구간 · 끝을 따지지 않고 지금 위치에서 그대로 (끌어 옮긴 뒤 이어 틀기, 웹 startPlayback) */
  const startNow = useCallback((exact = false) => {
    let start = timeRef.current;
    if (exact) {
      if (start >= Math.min(endRef.current, audioEndRef.current)) {
        setPlaying(false);
        return;
      }
    } else {
      const L = activeLoop(loopRef.current, endRef.current);
      if (start >= Math.min(endRef.current, audioEndRef.current) - 50) start = 0;
      if (L && (start < L.start || start >= L.end)) start = L.start;
    }

    timeRef.current = start;
    setTimeMs(start);
    stopFrame();
    const no = startNo.current;
    if (audioReady) {
      try {
        player.shouldCorrectPitch = true;
      } catch {
        /* ignore */
      }
      player.setPlaybackRate(rateRef.current, "high");
      void moveAudio(start).then(() => {
        if (startNo.current === no) player.play();
      });
    } else {
      clockStart.current = { wall: Date.now(), at: start };
    }
    setPlaying(true);
    frame.current = requestAnimationFrame(tick);
  }, [audioReady, moveAudio, player, stopFrame, tick]);

  const play = useCallback(() => {
    cancelCountIn();
    const useBeatUnit = Boolean(bpm && countInBeats);
    const opt = !useBeatUnit && countdownSec === COUNT_5678 ? 4 : countdownSec;
    const steps = countInLength(opt);
    if (steps <= 0) {
      startNow();
      return;
    }
    const stepMs = useBeatUnit && bpm ? Math.max(150, beatLengthMs(bpm) / rateRef.current) : 1000;
    let k = 0;
    const next = () => {
      if (k >= steps) {
        countTimer.current = null;
        setCountInDisplay(null);
        startNow();
        return;
      }
      setCountInDisplay(countInNumber(opt, k));
      k += 1;
      countTimer.current = setTimeout(next, stepMs);
    };
    next();
  }, [bpm, cancelCountIn, countInBeats, countdownSec, startNow]);

  playRef.current = play;

  /** 카운트 없이 지금 위치부터 바로 (박 맞추기 들어보기) */
  const playNow = useCallback(() => {
    cancelCountIn();
    startNow();
  }, [cancelCountIn, startNow]);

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
          startNow(true);
        }, SCRUB_RESUME_MS);
      }
      seek(ms);
    },
    [audioReady, cancelCountIn, player, seek, startNow, stopFrame],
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
      stopFrame();
      cancelCountIn();
      if (scrubTimer.current) clearTimeout(scrubTimer.current);
    },
    [cancelCountIn, stopFrame],
  );

  return {
    timeMs,
    playing,
    counting: countInDisplay != null,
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
