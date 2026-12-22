/**
 * 메트로놈 · 시작 카운트 소리.
 * 웹은 Web Audio 로 박마다 소리를 예약하지만 expo-audio 에는 예약이 없다.
 * 그래서 박 소리만 담은 음원(WAV)을 만들어 두 번째 재생기로 음악과 나란히 튼다.
 */
import { COUNT_5678, countInLength, gridCount, gridIndexAt, gridTime } from "./formationModel.js";

export const CLICK_SAMPLE_RATE = 22050;
/** 파일에는 두 배로 크게 담고 재생기 볼륨을 절반으로 쓴다 (작은 소리의 잡음을 줄인다) */
export const CLICK_FILE_GAIN = 2;

/** 웹 FormationEditor.jsx beep() 그대로: count 카운트 · go 마지막 카운트 · tick 박 · accent 8카운트의 1박 */
const SOUNDS = {
  count: { hz: 880, sec: 0.16, peak: 0.45, triangle: false },
  go: { hz: 1320, sec: 0.16, peak: 0.45, triangle: false },
  tick: { hz: 1000, sec: 0.06, peak: 0.32, triangle: true },
  accent: { hz: 1700, sec: 0.06, peak: 0.45, triangle: true },
};
const ATTACK_SEC = 0.005;
const FLOOR = 0.0001;

const cache = {};
/** 소리 하나 (16비트) */
export function clickSound(kind) {
  if (cache[kind]) return cache[kind];
  const { hz, sec, peak, triangle } = SOUNDS[kind];
  const top = peak * CLICK_FILE_GAIN;
  const n = Math.round(sec * CLICK_SAMPLE_RATE);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / CLICK_SAMPLE_RATE;
    // exponentialRampToValueAtTime: FLOOR → top (5ms) → FLOOR
    const gain = t < ATTACK_SEC ? FLOOR * (top / FLOOR) ** (t / ATTACK_SEC) : top * (FLOOR / top) ** ((t - ATTACK_SEC) / (sec - ATTACK_SEC));
    const wave = Math.sin(2 * Math.PI * hz * t);
    out[i] = Math.round((triangle ? (2 / Math.PI) * Math.asin(wave) : wave) * gain * 32767);
  }
  cache[kind] = out;
  return out;
}

/**
 * 박자로 세는 시작 카운트 계획 (웹 planCountIn). 셀 수 없으면 null.
 * from: 음악을 틀 위치 · countIn: 셀 박 (앞에 셀 박이 없으면 null → 그냥 from 부터)
 */
export function planCountIn({ grid, startAt, endMs, option }) {
  if (!grid || option <= 0) return null;
  let start = startAt;
  let index = gridIndexAt(start, grid);
  if (gridTime(index + 1, grid) - start < start - gridTime(index, grid)) index += 1;
  while (gridTime(index, grid) < 0) index += 1;
  const snapped = gridTime(index, grid);
  if (snapped < endMs) start = snapped;
  else index = gridIndexAt(start, grid);
  let first = index - countInLength(option);
  // 5·6·7·8: 시작 위치 앞의 5박부터 8까지 센다
  let fromFive = false;
  if (option === COUNT_5678) {
    // 5~8 네 박을 다 셀 수 있게 시작보다 4박 이상 앞의 5박 (6·7·8박에서 시작하면 한 마디 앞)
    let five = index - 4;
    while (five >= index - 11 && gridCount(five, grid).beat !== 5) five -= 1;
    if (five >= index - 11 && gridTime(five, grid) >= 0 && gridCount(five + 3, grid).beat === 8) {
      first = five;
      fromFive = true;
    }
  }
  while (first < index && gridTime(first, grid) < 0) first += 1;
  // 앞에 셀 박이 없다 (곡 맨 앞): 그냥 시작
  if (first >= index) return { from: start, countIn: null };
  return {
    // 첫 카운트 박을 넘어가는 순간을 잡도록 살짝 앞에서 출발
    from: Math.max(0, gridTime(first, grid) - 150),
    countIn: {
      until: start,
      first,
      // 5부터 셀 때는 8까지만 (그 뒤 시작 전 박은 메트로놈만)
      go: fromFive ? Math.min(index - 1, first + 3) : index - 1,
      option,
      // 5·6·7·8: 곡 맨 앞이라 박이 모자라면 뒤쪽 숫자(7·8 등)만 센다
      fixed: option === COUNT_5678 && !fromFive,
      skip: 4 - (index - first),
    },
  };
}

/**
 * 곡 시각 from ~ endMs 에서 소리 낼 박 [{ at: 곡 시각(ms), kind }].
 * 카운트 박은 메트로놈을 꺼 둬도 나고, 카운트가 끝날 때까지 메트로놈은 쉰다.
 * @param {{ grid: any, from?: number, endMs: number, metronome: boolean, countIn?: { first: number, go: number } | null }} options
 */
export function clickEvents({ grid, from = 0, endMs, metronome, countIn = null }) {
  const events = [];
  if (!grid) return events;
  for (let k = gridIndexAt(from - 1, grid); gridTime(k, grid) <= endMs; k += 1) {
    const at = gridTime(k, grid);
    if (at < 0 || at < from) continue;
    if (countIn && k <= countIn.go) {
      if (k >= countIn.first) events.push({ at, kind: k >= countIn.go ? "go" : "count" });
    } else if (metronome) {
      events.push({ at, kind: gridCount(k, grid).beat === 1 ? "accent" : "tick" });
    } else if (countIn) {
      break;
    }
  }
  return events;
}

/** 초로 세는 시작 카운트: 1초마다 한 번, 마지막은 go */
export function secondEvents(count) {
  return Array.from({ length: count }, (_, k) => ({ at: k * 1000, kind: k === count - 1 ? "go" : "count" }));
}

/**
 * 소리 목록 → WAV (모노 16비트). 파일의 0초 = 곡 시각 from, 배속이면 간격만 줄고 소리 높이는 그대로.
 * tailMs: 마지막 소리가 시작된 뒤의 길이
 */
export function clickTrackWav(events, { from = 0, rate = 1, tailMs = 500 } = {}) {
  const last = events.length ? events[events.length - 1].at : from;
  const samples = Math.ceil(((last - from) / rate / 1000 + tailMs / 1000) * CLICK_SAMPLE_RATE);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const head = new DataView(buffer);
  const text = (at, s) => {
    for (let i = 0; i < s.length; i += 1) head.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  head.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVEfmt ");
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, CLICK_SAMPLE_RATE, true);
  head.setUint32(28, CLICK_SAMPLE_RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  text(36, "data");
  head.setUint32(40, samples * 2, true);
  const pcm = new Int16Array(buffer, 44);
  for (const e of events) {
    const sound = clickSound(e.kind);
    const at = Math.round(((e.at - from) / rate / 1000) * CLICK_SAMPLE_RATE);
    pcm.set(at + sound.length > samples ? sound.subarray(0, samples - at) : sound, at);
  }
  return new Uint8Array(buffer);
}
