/**
 * 무대에 같이 띄우는 영상 (앱에만 있는 기능): 자리 계산과 곡에 맞춰 따라가기.
 * 화면 · 재생기와 상관없는 계산만 둔다.
 */

import { t } from "./i18n.js";

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const num = (raw, fallback, min, max) => (Number.isFinite(raw) ? clamp(raw, min, max) : fallback);

/* ───────── 저장하는 값 ───────── */

/** 영상과 곡의 차이는 이만큼까지 (ms) */
export const VIDEO_OFFSET_MAX = 60 * 60 * 1000;

/** 저장해 둔 영상 정보를 쓸 수 있는 모양으로 (주소가 없으면 null) */
export function cleanVideo(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.uri !== "string" || !raw.uri) return null;
  return {
    uri: raw.uri,
    name: typeof raw.name === "string" && raw.name ? raw.name : t("영상"),
    // 곡 0초에 보일 영상 위치. 음수면 영상이 곡보다 늦게 시작한다
    offsetMs: Math.round(num(raw.offsetMs, 0, -VIDEO_OFFSET_MAX, VIDEO_OFFSET_MAX)),
    durationMs: Math.round(num(raw.durationMs, 0, 0, Number.MAX_SAFE_INTEGER)),
    aspect: num(raw.aspect, 16 / 9, 0.2, 5),
    // null: 아직 고르지 않음 (연결한 음원이 없을 때만 소리를 낸다)
    sound: typeof raw.sound === "boolean" ? raw.sound : null,
    mirror: raw.mirror === true,
    hidden: raw.hidden === true,
  };
}

/** 영상 소리: 고른 적이 없으면 연결한 음원이 없을 때만 낸다 */
export const videoSoundOn = (video, hasMusic) => video.sound ?? !hasMusic;

/** 이 파일을 쓰는 다른 대형이 있는지 (복사한 대형은 같은 파일을 같이 쓴다) */
export function videoUsedElsewhere(shelf, id, uri) {
  return Object.entries(shelf).some(([other, video]) => other !== id && video?.uri === uri);
}

export const VIDEO_SIDES = ["top", "bottom", "left", "right"];
export const SPLIT_MIN = 0.2;
export const SPLIT_MAX = 0.8;
export const DEFAULT_VIDEO_VIEW = {
  mode: "float",
  // 떠 있는 창: 빈 자리에서의 위치(0~1)와 무대 칸 대비 크기
  x: 0,
  y: 0,
  size: 0.42,
  // 나눠 보기: 세로로 긴 칸과 가로로 긴 칸을 따로 기억한다
  tall: { side: "top", ratio: 0.42 },
  wide: { side: "left", ratio: 0.42 },
};

const cleanSplit = (raw, fallback) => ({
  side: VIDEO_SIDES.includes(raw?.side) ? raw.side : fallback.side,
  ratio: num(raw?.ratio, fallback.ratio, SPLIT_MIN, SPLIT_MAX),
});

export function cleanVideoView(raw) {
  const d = DEFAULT_VIDEO_VIEW;
  return {
    mode: raw?.mode === "split" ? "split" : "float",
    x: num(raw?.x, d.x, 0, 1),
    y: num(raw?.y, d.y, 0, 1),
    size: num(raw?.size, d.size, 0.1, 1),
    tall: cleanSplit(raw?.tall, d.tall),
    wide: cleanSplit(raw?.wide, d.wide),
  };
}

/* ───────── 자리 ───────── */

/** 떠 있는 창과 무대 칸 가장자리 사이 */
const EDGE = 8;
/** 버튼이 들어갈 만큼은 남긴다 */
const FLOAT_MIN_W = 132;
const FLOAT_MIN_H = 92;
/** 나눠 볼 때 두 칸 사이 손잡이 두께 */
export const SPLIT_BAR = 14;

/** 넓이가 host × size² 이고 비율이 aspect 인 창 크기 (버튼이 들어가고 무대 칸을 넘지 않게) */
function floatBox(host, size, aspect) {
  const maxW = Math.max(1, host.w - EDGE * 2);
  const maxH = Math.max(1, host.h - EDGE * 2);
  const side = size * Math.sqrt(host.w * host.h);
  let w = side * Math.sqrt(aspect);
  w = Math.max(w, FLOAT_MIN_W, FLOAT_MIN_H * aspect);
  w = Math.min(w, maxW, maxH * aspect);
  return { w, h: w / aspect };
}

const free = (host, box) => ({ x: Math.max(0, host.w - EDGE * 2 - box.w), y: Math.max(0, host.h - EDGE * 2 - box.h) });

export function floatRect(host, view, aspect) {
  const box = floatBox(host, view.size, aspect);
  const room = free(host, box);
  return { left: EDGE + view.x * room.x, top: EDGE + view.y * room.y, width: box.w, height: box.h };
}

/** 왼쪽 위 자리를 빈 자리 비율로 (창이 꽉 차서 움직일 수 없으면 전에 있던 쪽 그대로) */
function placeAt(host, view, box, left, top) {
  const room = free(host, box);
  return {
    ...view,
    x: room.x > 0 ? clamp((left - EDGE) / room.x, 0, 1) : view.x,
    y: room.y > 0 ? clamp((top - EDGE) / room.y, 0, 1) : view.y,
  };
}

/** 창 끌기 */
export function moveFloat(host, view, aspect, dx, dy) {
  const r = floatRect(host, view, aspect);
  return placeAt(host, view, { w: r.width, h: r.height }, r.left + dx, r.top + dy);
}

/** 폭을 width 로. anchor 자리(0~1)는 그대로 둔다 (0,0 = 왼쪽 위 · 0.5,0.5 = 가운데) */
export function resizeFloat(host, view, aspect, width, anchor = { x: 0, y: 0 }) {
  const before = floatRect(host, view, aspect);
  const base = Math.sqrt(host.w * host.h) * Math.sqrt(aspect);
  if (base <= 0) return view;
  const size = clamp(floatBox(host, clamp(width / base, 0.1, 1), aspect).w / base, 0.1, 1);
  const box = floatBox(host, size, aspect);
  return placeAt(
    host,
    { ...view, size },
    box,
    before.left + (before.width - box.w) * anchor.x,
    before.top + (before.height - box.h) * anchor.y,
  );
}

/** 창 위쪽 줄에 들어가는 버튼 수 (버튼 30 · 사이와 가장자리 6). 가로 폰의 세로 영상처럼 좁으면 하나만 들어간다 */
export const buttonRoom = (width) => clamp(Math.floor((width - 6) / 36), 1, 3);

/** 이 칸에서 쓰는 나눠 보기 설정 이름 */
export const splitKey = (host) => (host.w > host.h ? "wide" : "tall");

/** 나눠 보기: 영상 칸 · 손잡이 · 무대 칸 */
export function splitRects(host, split) {
  const across = split.side === "left" || split.side === "right";
  const total = Math.max(0, (across ? host.w : host.h) - SPLIT_BAR);
  const videoLen = Math.round(total * split.ratio);
  const first = split.side === "left" || split.side === "top";
  const at = (start, len) =>
    across ? { left: start, top: 0, width: len, height: host.h } : { left: 0, top: start, width: host.w, height: len };
  const videoStart = first ? 0 : total - videoLen + SPLIT_BAR;
  const stageStart = first ? videoLen + SPLIT_BAR : 0;
  return {
    video: at(videoStart, videoLen),
    bar: at(first ? videoLen : total - videoLen, SPLIT_BAR),
    stage: at(stageStart, total - videoLen),
  };
}

/** 손잡이를 (dx, dy) 끌었을 때의 영상 칸 비율 */
export function dragSplit(host, split, dx, dy) {
  const across = split.side === "left" || split.side === "right";
  const total = (across ? host.w : host.h) - SPLIT_BAR;
  if (total <= 0) return split.ratio;
  const grow = split.side === "left" || split.side === "top" ? 1 : -1;
  return clamp(split.ratio + (grow * (across ? dx : dy)) / total, SPLIT_MIN, SPLIT_MAX);
}

/* ───────── 곡에 맞춰 따라가기 ───────── */

/** 곡 시각에 보여야 할 영상 위치 (초). where: 영상이 시작하기 전 · 나오는 중 · 끝난 뒤 */
export function videoAt(songMs, offsetMs, durationMs) {
  const at = (songMs + offsetMs) / 1000;
  if (at < 0) return { at: 0, where: "before" };
  const end = durationMs > 0 ? durationMs / 1000 : Infinity;
  // 맨 끝으로 옮기면 화면이 비는 재생기가 있어 조금 앞에 세운다
  if (at >= end - 0.05) return { at: Math.max(0, end - 0.05), where: "after" };
  return { at, where: "in" };
}

/** 이보다 어긋나면 바로 옮긴다 (초) */
const FAR = 0.5;
/** 이 안이면 맞은 것으로 본다 (초) */
const NEAR = 0.03;
/** 따라잡을 때 배속을 바꾸는 세기 · 한도. 소리를 내는 중이면 귀에 띄지 않게 약하게 */
const PULL = { quiet: { gain: 2, max: 0.35 }, loud: { gain: 0.8, max: 0.1 } };

/** 재생 중 어긋남 고치기: 많이 어긋나면 옮기고(seek), 조금이면 배속을 살짝 바꿔 따라잡는다 */
export function followStep(videoSec, targetSec, rate, loud = false) {
  const drift = videoSec - targetSec;
  if (Math.abs(drift) > FAR * Math.max(1, rate)) return { seek: true, rate };
  if (Math.abs(drift) < NEAR) return { seek: false, rate };
  const { gain, max } = loud ? PULL.loud : PULL.quiet;
  return { seek: false, rate: Math.round(rate * (1 - clamp(drift * gain, -max, max)) * 100) / 100 };
}
