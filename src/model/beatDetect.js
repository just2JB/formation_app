/**
 * 음원에서 BPM 과 첫 박 위치를 어림한다 (웹 beatDetect.js 이식. 음원 풀기 · onset 은 trackDecoder.js).
 *
 * 1. '소리가 치는' 곡선(onset)이 몇 칸마다 되풀이되는지(자기상관)로 대략의 템포를 잡는다. 120 근처를 조금 더 믿는다.
 * 2. 그 근처 템포를 촘촘히 바꿔 가며, 박 자리에 치는 소리가 가장 많이 겹치는 템포·위치를 고른다.
 * 3. 첫 박은 음악이 실제로 시작되는 곳 이후의 첫 박 자리.
 *
 * 템포가 바뀌는 곡은 구간(fromMs~toMs)마다 따로 분석한다. 2배·절반으로 잡힐 수 있다 (화면에서 ×2 · ÷2 로 고친다).
 */
import { HOP, SR, WIN } from "./trackDecoder.js";

const MAX_SEC = 150;
/** 너무 짧으면(4초 미만) 템포를 믿을 수 없다 */
const MIN_SEC = 4;
const BPM_LOW = 60;
const BPM_HIGH = 200;
const FPS = SR / HOP;

/** 템포 bpm 으로 박을 놓았을 때 가장 잘 맞는 위치(칸)와 점수 */
function bestPhase(onset, fps, bpm) {
  const period = (60 * fps) / bpm;
  const n = onset.length;
  let best = { phase: 0, score: -1 };
  for (let phase = 0; phase < period; phase += 1) {
    let score = 0;
    // pos 에서 가장 가까운 칸 (마지막 칸을 넘어가면 0)
    for (let pos = phase; pos < n; pos += period) {
      const i = (pos + 0.5) | 0;
      if (i < n) score += onset[i];
    }
    if (score > best.score) best = { phase, score };
  }
  return best;
}

/** 템포 찾기를 잘게 나눈 것: 후보 하나를 볼 때마다 쉴 자리를 준다 */
function* analyzeSteps(onset, fps) {
  const n = onset.length;
  // 1. 자기상관 + 120 근처 가중
  let coarse = null;
  const minLag = Math.floor((60 * fps) / BPM_HIGH);
  const maxLag = Math.ceil((60 * fps) / BPM_LOW);
  for (let lag = minLag; lag <= maxLag && lag < n; lag += 1) {
    let r = 0;
    for (let i = 0; i + lag < n; i += 1) r += onset[i] * onset[i + lag];
    r /= n - lag;
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const score = r * prior;
    if (!coarse || score > coarse.score) coarse = { bpm, score };
    yield;
  }
  // 소리가 없는 음원은 어떤 템포도 믿을 수 없다 (웹은 이때 아무 템포나 돌려준다)
  if (!coarse || !(coarse.score > 0)) return null;

  // 2. 근처 템포를 촘촘히
  let best = null;
  for (let bpm = coarse.bpm * 0.96; bpm <= coarse.bpm * 1.04; bpm += 0.05) {
    const { phase, score } = bestPhase(onset, fps, bpm);
    if (!best || score > best.score) best = { bpm, phase, score };
    yield;
  }
  let bpm = Math.round(best.bpm * 10) / 10;
  if (Math.abs(bpm - Math.round(bpm)) <= 0.15) bpm = Math.round(bpm);

  // 프레임 i 의 세기 증가는 창 끝 무렵에 들어온 소리 → 그 시각으로
  const frameMs = (i) => ((i * HOP + WIN - HOP / 2) / SR) * 1000;
  const beatMs = 60000 / bpm;
  const phaseMs = frameMs(best.phase);

  // 3. 음악이 시작되는 곳: 치는 소리가 처음으로 꽤 커지는 칸
  let peak = 0;
  for (let i = 0; i < n; i += 1) peak = Math.max(peak, onset[i]);
  let startFrame = 0;
  for (let i = 0; i < n; i += 1) {
    if (onset[i] >= peak * 0.25) {
      startFrame = i;
      break;
    }
  }
  const startMs = frameMs(startFrame);
  const k = Math.ceil((startMs - beatMs * 0.3 - phaseMs) / beatMs);
  let offsetMs = phaseMs + k * beatMs;
  while (offsetMs < 0) offsetMs += beatMs;
  return { bpm, offsetMs: Math.round(offsetMs) };
}

/** 한 번에 이만큼만 계산하고 화면에 차례를 넘긴다 (ms) */
const SLICE_MS = 8;

/**
 * onset: 곡 전체의 치는 곡선 (trackDecoder decodeTrack).
 * range: { fromMs, toMs } 이 구간만 분석 (템포 구간별, 최대 MAX_SEC 초). offsetMs 는 곡 전체 기준 시각.
 * 폰에선 다 합쳐 1초 가까이 걸려서, 재생 중에도 화면이 멈추지 않게 조금씩 나눠 계산한다.
 * @param {Float32Array} onset
 * @param {{ fromMs?: number, toMs?: number }} [range]
 * @returns {Promise<{ bpm: number, offsetMs: number } | null>}
 */
export async function detectBeat(onset, { fromMs = 0, toMs = Infinity } = {}) {
  const from = Math.round((Math.max(0, fromMs) / 1000) * FPS);
  // 창 하나가 구간 끝을 넘지 않는 데까지
  const seconds = Math.min(MAX_SEC, (toMs - fromMs) / 1000, (onset.length - from) / FPS + WIN / SR);
  if (!(seconds >= MIN_SEC)) return null;
  const count = Math.floor((seconds * SR - WIN) / HOP);
  const steps = analyzeSteps(onset.slice(from, from + count), FPS);
  let step = steps.next();
  while (!step.done) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const until = Date.now() + SLICE_MS;
    while (!step.done && Date.now() < until) step = steps.next();
  }
  const result = step.value;
  return result ? { ...result, offsetMs: result.offsetMs + Math.round((from / FPS) * 1000) } : null;
}
