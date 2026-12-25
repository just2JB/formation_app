/* 박자 (8카운트)
 * bpm: 분당 박 수, beatOffsetMs: 1카운트의 1박이 나오는 시각.
 * 박 번호 index 는 첫 박이 0, 그 앞은 음수. 8박이 한 묶음(1카운트 = 1~8).
 */

export const BPM_MIN = 30;
export const BPM_MAX = 300;

/** 범위 밖이거나 숫자가 아니면 null (박자 없음) */
export function cleanBpm(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < BPM_MIN || n > BPM_MAX) return null;
  return Math.round(n * 100) / 100;
}

export function beatLengthMs(bpm) {
  return 60000 / bpm;
}

/**
 * 1박 자리를 곡 맨 앞쪽 8카운트로 당긴다 (같은 박 자리 유지).
 * 곡 중간을 1박으로 찍어도 그 앞 박들이 버려지지 않고 앞 8카운트로 이어진다.
 */
export function earliestBarOffset(offsetMs, bpm) {
  if (!bpm) return Math.max(0, Math.round(offsetMs));
  const bar = 8 * beatLengthMs(bpm);
  return Math.round(((offsetMs % bar) + bar) % bar);
}

/**
 * 탭으로 박자 재기. taps: 1박부터 박마다 누른 시각(ms), 첫 탭이 1박.
 * knownBpm 이 있으면 위치(첫 박)만, 없으면 4번째 탭부터 BPM 도 잰다.
 * @returns {{ bpm: number, offsetMs: number } | null} 아직 탭이 모자라거나 BPM 이 범위 밖이면 null
 */
export function tapTempo(taps, knownBpm) {
  const knownLength = knownBpm ? beatLengthMs(knownBpm) : null;
  if (taps.length < (knownLength ? 2 : 4)) return null;
  let bpm = knownBpm;
  let length = knownLength;
  if (!length) {
    // 탭 번호 j 와 시각의 직선 기울기 = 박 간격
    const n = taps.length;
    const meanJ = (n - 1) / 2;
    const meanT = taps.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    taps.forEach((tt, j) => {
      num += (j - meanJ) * (tt - meanT);
      den += (j - meanJ) ** 2;
    });
    bpm = cleanBpm(Math.round((60000 / (num / den)) * 10) / 10);
    if (!bpm) return null;
    length = beatLengthMs(bpm);
  }
  // 탭마다 박 번호를 붙여 평균 위치를 구하고, 8박씩 당겨 맨 앞의 1박으로
  let sum = 0;
  taps.forEach((tt) => {
    const index = Math.round((tt - taps[0]) / length);
    sum += tt - index * length;
  });
  const first = sum / taps.length;
  const bar = 8 * length;
  return { bpm, offsetMs: Math.round(first - Math.floor(first / bar) * bar) };
}

/** 박 번호 → { eight: 몇 번째 8카운트(1부터), beat: 1~8 } */
export function countOf(index) {
  return { eight: Math.floor(index / 8) + 1, beat: (((index % 8) + 8) % 8) + 1 };
}

/* 템포 구간
 * 곡 중간에 템포가 바뀌면 tempoChanges: [{ atMs, bpm, offsetMs }] (시각 순).
 *  atMs: 구간 시작(경계), offsetMs: 그 구간의 1박 (곡 전체 기준 ms). 구간마다 1박이 따로 있다.
 * 구간 0 은 doc.bpm · doc.beatOffsetMs. 박 번호(index)는 구간을 넘어 이어지고,
 * 카운트(1~8)는 구간마다 그 구간의 1박 기준으로 센다.
 */

/** 구간끼리 최소 간격 (서버와 같게) */
export const TEMPO_GAP_MS = 500;

/**
 * 박 계산표. bpm 이 없으면 null.
 * @returns {{ at: number, bpm: number, len: number, offset: number, first: number, base: number }[] | null}
 *  at: 구간 시작(구간 0 은 -Infinity), offset: 구간의 1박(local 0),
 *  first: 구간 안 첫 박의 local 번호, base: 그 첫 박의 index
 */
export function tempoGrid(bpm, offsetMs = 0, changes = []) {
  if (!bpm) return null;
  const grid = [{ at: -Infinity, bpm, len: beatLengthMs(bpm), offset: offsetMs, first: 0, base: 0 }];
  for (const c of changes ?? []) {
    const prev = grid[grid.length - 1];
    if (!c?.bpm || !(c.atMs - (prev.at === -Infinity ? 0 : prev.at) >= TEMPO_GAP_MS)) continue;
    const len = beatLengthMs(c.bpm);
    const offset = c.offsetMs ?? c.atMs;
    const first = Math.ceil((c.atMs - offset) / len - 1e-6);
    const firstTime = offset + first * len;
    // 앞 구간 박은 경계 전까지, 그리고 새 구간 첫 박에 너무 붙은 것(박 간격 40% 안)은 치지 않는다
    const cutoff = Math.min(c.atMs, firstTime - 0.4 * prev.len);
    const lastLocal = Math.ceil((cutoff - prev.offset) / prev.len - 1e-6) - 1;
    // 처음 구간은 1박 앞 박(음수)도 있으니 그대로. 중간 구간은 박이 하나도 없을 수 있다 (번호는 뒤로 가지 않게)
    const next = prev.base + (lastLocal - prev.first) + 1;
    grid.push({ at: c.atMs, bpm: c.bpm, len, offset, first, base: prev.at === -Infinity ? next : Math.max(prev.base, next) });
  }
  return grid;
}

/** 구간의 1박 자리를 구간 시작 뒤 첫 8카운트 안으로 (같은 박 자리 유지) */
export function sectionBarOffset(offsetMs, atMs, bpm) {
  const bar = 8 * beatLengthMs(bpm);
  return Math.round(atMs + ((((offsetMs - atMs) % bar) + bar) % bar));
}

/** 그 시각이 속한 구간 번호 */
export function gridSectionAt(timeMs, grid) {
  let i = 0;
  while (i + 1 < grid.length && grid[i + 1].at <= timeMs) i += 1;
  return i;
}

/** 그 시각까지 나온 마지막 박 번호 */
export function gridIndexAt(timeMs, grid) {
  const i = gridSectionAt(timeMs, grid);
  const s = grid[i];
  const local = Math.floor((timeMs - s.offset) / s.len + 1e-6);
  // 구간 시작 ~ 첫 박 사이면 앞 구간의 마지막 박
  const index = i > 0 && local < s.first ? s.base - 1 : s.base + local - s.first;
  return i + 1 < grid.length ? Math.min(index, grid[i + 1].base - 1) : index;
}

function sectionOfIndex(index, grid) {
  let i = 0;
  while (i + 1 < grid.length && grid[i + 1].base <= index) i += 1;
  return grid[i];
}

/** 박 번호 → 시각(ms) */
export function gridTime(index, grid) {
  const s = sectionOfIndex(index, grid);
  return s.offset + (s.first + index - s.base) * s.len;
}

/** 박 번호 → 카운트 { eight, beat } (구간마다 그 구간 1박부터) */
export function gridCount(index, grid) {
  const s = sectionOfIndex(index, grid);
  return countOf(s.first + index - s.base);
}
