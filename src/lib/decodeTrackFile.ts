import type { Track } from "./trackAnalysis";

/**
 * 앱: 음원 풀기는 숨긴 WebView(TrackDecoder.tsx)가 한다. 여기는 일감을 줄 세우고 결과를 기다리는 곳.
 * 폰 메모리를 아끼려고 한 번에 하나씩 푼다.
 */
export type DecodeJob = { id: number; uri: string; settle: (result: Track | Error) => void };

/** 이만큼 아무 소식이 없으면 그만둔다 (WebView 가 없거나 멈춤) */
const STALL_MS = 40_000;

let nextId = 1;
let jobs: DecodeJob[] = [];
let stall: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

export const subscribeJobs = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
/** 지금 풀 일감 (없으면 null) */
export const currentJob = () => jobs[0] ?? null;

/** 일이 나아가고 있다는 소식: 멈춤 시계를 다시 센다 */
export function touchJob() {
  if (stall) clearTimeout(stall);
  const job = currentJob();
  stall = job ? setTimeout(() => job.settle(new Error("decode stalled")), STALL_MS) : null;
}

export function decodeTrackFile(uri: string): Promise<Track> {
  return new Promise((resolve, reject) => {
    const job: DecodeJob = {
      id: nextId,
      uri,
      settle: (result) => {
        if (!jobs.includes(job)) return; // 이미 끝난 일
        jobs = jobs.filter((j) => j !== job);
        touchJob();
        listeners.forEach((fn) => fn());
        if (result instanceof Error) reject(result);
        else resolve(result);
      },
    };
    nextId += 1;
    jobs = [...jobs, job];
    if (jobs.length === 1) touchJob();
    listeners.forEach((fn) => fn());
  });
}
