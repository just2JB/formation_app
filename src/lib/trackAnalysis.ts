import { useEffect, useState } from "react";
import { decodeTrackFile } from "./decodeTrackFile";

/** 음원에서 뽑은 것: 파형(10ms 칸, 0~255)과 '소리가 치는' 곡선 (model/trackDecoder.js) */
export type Track = { durationMs: number; peaks: Uint8Array; onset: Float32Array };

/** 최근 음원 몇 개는 기억한다 (창을 다시 열 때마다 풀지 않게) */
const KEEP = 3;
const cache = new Map<string, Promise<Track>>();

export function loadTrack(uri: string): Promise<Track> {
  const hit = cache.get(uri);
  if (hit) return hit;
  const loading = decodeTrackFile(uri);
  cache.set(uri, loading);
  // 실패는 기억하지 않는다: 다시 열면 다시 해 본다
  loading.catch(() => cache.delete(uri));
  while (cache.size > KEEP) cache.delete(cache.keys().next().value as string);
  return loading;
}

export type TrackStatus = "none" | "loading" | "ready" | "error";

/** 음원의 파형. 이 훅을 쓰는 화면이 떠 있을 때만 푼다 */
export function useTrack(uri: string | null): { status: TrackStatus; track: Track | null } {
  const [result, setResult] = useState<{ uri: string; track: Track | null } | null>(null);
  useEffect(() => {
    if (!uri) return undefined;
    let alive = true;
    loadTrack(uri)
      .then((track) => alive && setResult({ uri, track }))
      .catch(() => alive && setResult({ uri, track: null }));
    return () => {
      alive = false;
    };
  }, [uri]);
  if (!uri) return { status: "none", track: null };
  if (result?.uri !== uri) return { status: "loading", track: null };
  return { status: result.track ? "ready" : "error", track: result.track };
}
