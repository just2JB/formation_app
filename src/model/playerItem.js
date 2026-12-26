import { clampRate } from "./formationModel.js";
import { cleanLoop } from "./loop.js";
import { t } from "./i18n.js";

/** 플레이어 목록의 한 줄: 앱에 넣은 파일 하나와, 마지막에 두고 간 상태 */

/** 저장해 두는 파형의 칸 수 */
export const WAVE_SIZE = 160;
/** 끝에서 이 안에 두고 갔으면 다 본 것으로 치고 처음부터 */
const TAIL_MS = 3000;

const count = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

/** 저장해 둔 값을 쓸 수 있는 모양으로 (파일 이름이 없으면 null) */
export function cleanPlayerItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.id !== "string" || !raw.id || typeof raw.file !== "string" || !raw.file) return null;
  return {
    id: raw.id,
    /** 앱 폴더 안의 파일 이름 (웹 빌드는 blob: 주소) */
    file: raw.file,
    /** 든 폴더 (playerFolder). 폴더 밖이면 null */
    folder: typeof raw.folder === "string" && raw.folder ? raw.folder : null,
    /** 다른 앱에서 연 파일이면 그때의 주소: 같은 것을 또 열면 다시 넣지 않는다 */
    from: typeof raw.from === "string" && raw.from.startsWith("content:") ? raw.from : null,
    /** 목록에 보일 장면. 영상만 */
    thumb: typeof raw.thumb === "string" && raw.thumb ? raw.thumb : null,
    /** 소리의 크기 (0~99 를 WAVE_SIZE 칸). 음원만 */
    wave: cleanWave(raw.wave),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : raw.video === true ? t("영상") : t("음원"),
    video: raw.video === true,
    bytes: count(raw.bytes),
    durationMs: count(raw.durationMs),
    aspect: Number.isFinite(raw.aspect) && raw.aspect > 0 ? Math.min(5, Math.max(0.2, raw.aspect)) : null,
    openedAt: count(raw.openedAt),
    atMs: count(raw.atMs),
    rate: clampRate(raw.rate ?? 1),
    loop: cleanLoop(raw.loop),
    mirror: raw.mirror === true,
  };
}

function cleanWave(raw) {
  if (!Array.isArray(raw) || raw.length !== WAVE_SIZE) return null;
  return raw.map((v) => (Number.isFinite(v) ? Math.min(99, Math.max(0, Math.round(v))) : 0));
}

/** 이어서 볼 자리 */
export function resumeAt({ atMs, durationMs }) {
  return durationMs > 0 && atMs > durationMs - TAIL_MS ? 0 : atMs;
}

/** 파일 이름에서 확장자를 뺀 이름 */
export const fileTitle = (name) => name.replace(/\.[a-zA-Z0-9]{2,5}$/, "").trim();

/** 값들을 n 칸으로: 칸마다 평균 */
function bins(values, n) {
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * values.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * values.length) / n));
    let sum = 0;
    for (let k = from; k < to && k < values.length; k += 1) sum += values[k];
    return sum / (to - from);
  });
}

/**
 * 음원에서 뽑은 파형(10ms 칸)을 저장할 모양으로. 빈 음원이면 null.
 * 칸마다 가장 큰 소리를 쓰면 요즘 노래는 처음부터 끝까지 꽉 차 보인다 → 평균을 쓰고, 큰 곳과 작은 곳이 갈리게 벌린다.
 */
export function packWave(peaks) {
  if (peaks.length === 0) return null;
  const bars = bins(peaks, WAVE_SIZE);
  const top = Math.max(...bars);
  return bars.map((v) => (top > 0 ? Math.round((v / top) ** 1.6 * 99) : 0));
}

/** 저장한 파형을 화면에 놓을 n 칸으로 (0~1) */
export const fitWave = (wave, n) => bins(wave, n).map((v) => v / 99);
