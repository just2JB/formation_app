import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { COUNT_5678, beatLengthMs, clampRate, countInLength, countInNumber } from "@/model/formationModel";

export type AudioState = "none" | "loading" | "ready" | "error";
export type LoopRange = { start: number | null; end: number | null; on: boolean };

type PlaybackOptions = {
  bpm?: number | null;
  countdownSec?: number;
  countInBeats?: boolean;
};

/**
 * 재생 시계. 로컬 음원 URI가 있으면 음원 위치가 시계, 없으면 앱 안 시계.
 * 배속(피치 유지) · 구간 반복(A-B) · 재생 전 카운트인(4/8/5·6·7·8) 지원.
 */
export function usePlayback(audioUri: string | null, formationsEndMs: number, options?: PlaybackOptions) {
  const bpm = options?.bpm ?? null;
  const countdownSec = options?.countdownSec ?? 0;
  const countInBeats = options?.countInBeats ?? true;

  const [audioState, setAudioState] = useState<AudioState>(audioUri ? "loading" : "none");
  const player = useAudioPlayer(audioUri ? { uri: audioUri } : null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);

  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRateState] = useState(1);
  const [loop, setLoop] = useState<LoopRange>({ start: null, end: null, on: false });
  const [countInDisplay, setCountInDisplay] = useState<number | null>(null);

  const timeRef = useRef(0);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const frame = useRef<number | null>(null);
  const clockStart = useRef({ wall: 0, at: 0 });
  const countTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!audioUri) {
      setAudioState("none");
      return;
    }
    try {
      player.shouldCorrectPitch = true;
    } catch {
      /* ignore */
    }
    setAudioState(status.isLoaded ? "ready" : "loading");
  }, [audioUri, player, status.isLoaded]);

  const audioReady = audioState === "ready";
  const audioDurationMs = audioReady && Number.isFinite(status.duration) ? status.duration * 1000 : 0;
  const endMs = Math.max(formationsEndMs, audioDurationMs);
  const endRef = useRef(endMs);
  endRef.current = endMs;

  const stopFrame = useCallback(() => {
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
    stopFrame();
    if (audioReady) player.pause();
    setPlaying(false);
  }, [audioReady, cancelCountIn, player, stopFrame]);

  const seek = useCallback(
    (ms: number) => {
      const t = Math.min(Math.max(0, ms), endRef.current);
      timeRef.current = t;
      setTimeMs(t);
      clockStart.current = { wall: Date.now(), at: t };
      if (audioReady) void player.seekTo(t / 1000);
    },
    [audioReady, player],
  );

  const tick = useCallback(() => {
    let t: number;
    if (audioReady) {
      t = player.currentTime * 1000;
    } else {
      const { wall, at } = clockStart.current;
      t = at + (Date.now() - wall) * rateRef.current;
    }

    const L = loopRef.current;
    if (L.on && L.start != null && L.end != null && L.end > L.start + 100 && t >= L.end) {
      seek(L.start);
      frame.current = requestAnimationFrame(tick);
      return;
    }

    if (t >= endRef.current) {
      t = endRef.current;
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
  }, [audioReady, player, seek, stopFrame]);

  const startNow = useCallback(() => {
    const L = loopRef.current;
    let start = timeRef.current;
    if (L.on && L.start != null && L.end != null && L.end > L.start + 100) {
      if (start < L.start || start >= L.end - 50) start = L.start;
    } else if (start >= endRef.current - 50) {
      start = 0;
    }

    timeRef.current = start;
    setTimeMs(start);
    if (audioReady) {
      try {
        player.shouldCorrectPitch = true;
      } catch {
        /* ignore */
      }
      player.setPlaybackRate(rateRef.current, "high");
      void player.seekTo(start / 1000).then(() => player.play());
    } else {
      clockStart.current = { wall: Date.now(), at: start };
    }
    setPlaying(true);
    stopFrame();
    frame.current = requestAnimationFrame(tick);
  }, [audioReady, player, stopFrame, tick]);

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

  const setRate = useCallback(
    (next: number) => {
      const clamped = clampRate(next);
      clockStart.current = { wall: Date.now(), at: timeRef.current };
      setRateState(clamped);
      rateRef.current = clamped;
      if (audioReady) {
        try {
          player.shouldCorrectPitch = true;
        } catch {
          /* ignore */
        }
        player.setPlaybackRate(clamped, "high");
      }
    },
    [audioReady, player],
  );

  const setLoopPoint = useCallback((which: "start" | "end") => {
    const point = Math.round(timeRef.current);
    setLoop((prev) => {
      let start = which === "start" ? point : prev.start;
      let end = which === "end" ? point : prev.end;
      if (start != null && end != null && start > end) {
        [start, end] = [end, start];
      }
      const ready = start != null && end != null && end > start + 100;
      return { start, end, on: ready };
    });
  }, []);

  const setLoopOn = useCallback((on: boolean) => {
    setLoop((prev) => {
      const ready = prev.start != null && prev.end != null && prev.end > prev.start + 100;
      return { ...prev, on: ready ? on : false };
    });
  }, []);

  const clearLoop = useCallback(() => {
    setLoop({ start: null, end: null, on: false });
  }, []);

  useEffect(
    () => () => {
      stopFrame();
      cancelCountIn();
    },
    [cancelCountIn, stopFrame],
  );

  return {
    timeMs,
    playing,
    counting: countInDisplay != null,
    countInDisplay,
    play,
    pause,
    cancelCountIn,
    seek,
    rate,
    setRate,
    endMs,
    audioState,
    loop,
    setLoopPoint,
    setLoopOn,
    clearLoop,
  };
}
