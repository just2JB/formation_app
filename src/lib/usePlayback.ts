import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAudioUrl } from "@/api/choreography";

export type AudioState = "none" | "loading" | "ready" | "error";

/**
 * 재생 시계. 음원이 있으면 음원 위치가 시계, 없으면 앱 안 시계.
 * 시간은 웹과 같이 ms, 음원 시간 = 타임라인 시간.
 */
export function usePlayback(assetId: string | null, formationsEndMs: number) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<AudioState>(assetId ? "loading" : "none");
  const player = useAudioPlayer(audioUrl ? { uri: audioUrl } : null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);

  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRateState] = useState(1);
  const timeRef = useRef(0);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const frame = useRef<number | null>(null);
  const clockStart = useRef({ wall: 0, at: 0 });

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // 서명 주소는 1시간짜리: 대형을 열 때 받는다
  useEffect(() => {
    let cancelled = false;
    setAudioUrl(null);
    if (!assetId) {
      setAudioState("none");
      return;
    }
    setAudioState("loading");
    fetchAudioUrl(assetId)
      .then((url) => {
        if (!cancelled) setAudioUrl(url);
      })
      .catch(() => {
        if (!cancelled) setAudioState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [assetId]);

  useEffect(() => {
    if (audioUrl && status.isLoaded) setAudioState("ready");
  }, [audioUrl, status.isLoaded]);

  const audioReady = audioState === "ready";
  const audioDurationMs = audioReady && Number.isFinite(status.duration) ? status.duration * 1000 : 0;
  const endMs = Math.max(formationsEndMs, audioDurationMs);
  const endRef = useRef(endMs);
  endRef.current = endMs;

  const stopFrame = () => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  const pause = useCallback(() => {
    stopFrame();
    if (audioReady) player.pause();
    setPlaying(false);
  }, [audioReady, player]);

  const tick = useCallback(() => {
    let t: number;
    if (audioReady) {
      t = player.currentTime * 1000;
    } else {
      const { wall, at } = clockStart.current;
      t = at + (Date.now() - wall) * rateRef.current;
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
  }, [audioReady, player]);

  const play = useCallback(() => {
    const start = timeRef.current >= endRef.current - 50 ? 0 : timeRef.current;
    timeRef.current = start;
    setTimeMs(start);
    if (audioReady) {
      player.setPlaybackRate(rateRef.current);
      void player.seekTo(start / 1000).then(() => player.play());
    } else {
      clockStart.current = { wall: Date.now(), at: start };
    }
    setPlaying(true);
    stopFrame();
    frame.current = requestAnimationFrame(tick);
  }, [audioReady, player, tick]);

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

  const setRate = useCallback(
    (next: number) => {
      // 앱 안 시계는 바뀐 순간부터 새 속도로
      clockStart.current = { wall: Date.now(), at: timeRef.current };
      setRateState(next);
      rateRef.current = next;
      if (audioReady) player.setPlaybackRate(next);
    },
    [audioReady, player],
  );

  useEffect(() => stopFrame, []);

  return { timeMs, playing, play, pause, seek, rate, setRate, endMs, audioState };
}
