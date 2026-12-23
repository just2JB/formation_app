import { curvePointAt, floorHeightAt, gridXs, gridYs, stageOutline, stageShape } from "./formationModel.js";

/**
 * 3D 보기 계산 (그리기와 떼어 둔 부분, 웹 Formation3D.jsx · figure3d.js 와 같은 값).
 * 좌표: 저장 좌표 x → X, y(뒤 0 → 앞 depth) → Z(+ 가 관객 쪽). 무대 가운데가 원점.
 */

export const DEG = Math.PI / 180;
export const THIGH = 0.45;
export const SHIN = 0.45;
/** 무대 아래 공간이 있을 때 무대 높이 (m) */
export const STAGE_H = 0.8;
/** 동선 점 개수 */
export const PATH_POINTS = 25;
/** 이보다 짧은 동선에는 휘기 손잡이를 달지 않는다 (m) */
export const MIN_BEND_PATH = 0.75;
/** 누르기 쉽게 몸을 감싼 기둥 */
export const HIT_RADIUS = 0.3;
export const HIT_HEIGHT = 1.76;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 몸 높이 → 무릎 굽힘 · 상체 숙임 (라디안) · 눕기 0~1. 0 서기 · 1 숙이기 · 2 앉기 · 3 눕기, 사이 값은 이어서 */
export function poseFor(level) {
  const l = clamp(level || 0, 0, 3);
  // 2 → 3: 앉은 자세에서 다리 펴며 뒤로 눕는다
  const lie = Math.max(0, l - 2);
  const knee = l <= 1 ? l * 35 : l <= 2 ? 35 + (l - 1) * 40 : 75 * (1 - lie);
  const lean = l <= 1 ? l * 45 : l <= 2 ? 45 - (l - 1) * 20 : 25 * (1 - lie);
  return { knee: knee * DEG, lean: lean * DEG, lie };
}

/** 방향 정하는 원: 저장 좌표 각도(0 = 관객 쪽, 90 = 관객이 볼 때 오른쪽), 45° 단위 */
export function snapFacing(vx, vy) {
  const deg = (Math.atan2(vx, vy) * 180) / Math.PI;
  return (((Math.round(deg / 45) * 45) % 360) + 360) % 360;
}

/** 몸 색이 밝으면 진한 숫자 (2D 무대와 같게) */
export function darkInk(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return true;
  const n = parseInt(m[1], 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}

/** 무대 높이: 무대 위 0, 아래 공간 -STAGE_H, 사물 위는 그 높이 */
export function stageHeights(stage) {
  const shape = stageShape(stage);
  const outline = stageOutline(shape);
  const drop = shape.floor ? STAGE_H : 0;
  const onStage = (x, y) => {
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
      const a = outline[i];
      const c = outline[j];
      if (a.y > y !== c.y > y && x < ((c.x - a.x) * (y - a.y)) / (c.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };
  /** 그 자리 바닥 높이 (테두리 위는 무대로) */
  const base = (x, y) =>
    drop && !onStage(x, y) && !onStage(x + 0.001, y + 0.001) && !onStage(x - 0.001, y - 0.001) ? -drop : 0;
  const b = shape.bounds;
  return {
    shape,
    outline,
    drop,
    base,
    cx: shape.width / 2,
    cz: shape.depth / 2,
    size: Math.max(b.x1 - b.x0, b.y1 - b.y0),
    /** 사람 · 원이 설 높이: 바닥 + 사물 위 */
    heightAt: (x, y) => base(x, y) + floorHeightAt(stage.marks, x, y),
  };
}

/** 칸 선: 칸 조각마다 그 자리 높이에 (선분 양 끝 좌표를 이어 붙인 배열) */
export function gridLines(stage, H = stageHeights(stage)) {
  const { shape, base, cx, cz } = H;
  const b = shape.bounds;
  const out = [];
  const seg = (x0, y0, x1, y1) => {
    const h = base((x0 + x1) / 2, (y0 + y1) / 2) + 0.003;
    out.push(x0 - cx, h, y0 - cz, x1 - cx, h, y1 - cz);
  };
  const gx = gridXs(stage, b.x0 - 1e-3, b.x1 + 1e-3);
  const gy = gridYs(stage, b.y0 - 1e-3, b.y1 + 1e-3);
  // 무대 가장자리에서도 끊어야 높이가 맞다
  const st = shape.thrust;
  const cuts = (list, lo, hi) => [...new Set([lo, ...list, hi].map((v) => clamp(v, lo, hi)))].sort((p, q) => p - q);
  const ys = cuts([...gy, 0, shape.depth, ...(st ? [shape.depth + st.depth] : [])], b.y0, b.y1);
  const xs = cuts([...gx, 0, shape.width, ...(st ? [st.x, st.x + st.width] : [])], b.x0, b.x1);
  for (const x of gx) for (let k = 0; k < ys.length - 1; k += 1) seg(x, ys[k], x, ys[k + 1]);
  for (const y of gy) for (let k = 0; k < xs.length - 1; k += 1) seg(xs[k], y, xs[k + 1], y);
  return out;
}

/** 동선 위 점들 (저장 좌표) */
export function pathPoints(from, to, bend) {
  const pts = [];
  for (let i = 0; i < PATH_POINTS; i += 1) {
    const t = i / (PATH_POINTS - 1);
    pts.push(bend ? curvePointAt(from, to, bend, t) : { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  return pts;
}

/* ───────── 카메라: 끌어서 돌리기 · 두 손가락 확대와 이동 (three OrbitControls 와 같은 셈, 감속 포함) ───────── */

export const FOV = 38;
const DAMPING = 0.05;
const MAX_POLAR = Math.PI / 2 - 0.04;
const MIN_DISTANCE = 2;
const MAX_DISTANCE = 80;

/** 처음 화면: 관객 쪽 위에서 무대 전체 (size = 무대 긴 변 m) */
export function createOrbit(size) {
  const y = size * 0.75 + 2 - 0.6;
  const z = size * 0.95 + 3;
  const radius = Math.hypot(y, z);
  return {
    theta: 0,
    phi: Math.acos(y / radius),
    radius,
    target: { x: 0, y: 0.6, z: 0 },
    dTheta: 0,
    dPhi: 0,
    scale: 1,
    pan: { x: 0, y: 0, z: 0 },
  };
}

/**
 * 좁은 화면(세로 폰)에서 무대 좌우가 잘리지 않게 뒤로 물러난 처음 화면. 넓으면 웹과 같은 자리.
 * points = 화면 안에 들어와야 할 점들, aspect = 화면 가로 ÷ 세로
 */
export function fitOrbit(size, points, aspect) {
  const o = createOrbit(size);
  const half = Math.tan((FOV / 2) * DEG) * aspect * 0.96;
  const { position, right } = orbitAxes(o);
  // 보는 방향으로 d 만큼 물러나면 깊이가 d 만큼 늘어난다: |옆으로 떨어진 거리| ≤ (깊이 + d)·half
  const look = ["x", "y", "z"].map((k) => (o.target[k] - position[k]) / o.radius);
  let back = 0;
  for (const p of points) {
    const v = [p.x - position.x, p.y - position.y, p.z - position.z];
    const depth = v[0] * look[0] + v[1] * look[1] + v[2] * look[2];
    const aside = Math.abs(v[0] * right.x + v[1] * right.y + v[2] * right.z);
    back = Math.max(back, aside / half - depth);
  }
  o.radius = Math.min(MAX_DISTANCE, o.radius + back);
  return o;
}

/** 화면을 px 만큼 끌었을 때 (height = 화면 높이) */
export function orbitRotate(o, dx, dy, height) {
  o.dTheta -= (2 * Math.PI * dx) / height;
  o.dPhi -= (2 * Math.PI * dy) / height;
}

/** ratio > 1 이면 다가간다 */
export function orbitZoom(o, ratio) {
  if (ratio > 0) o.scale /= ratio;
}

/** 화면 방향으로 옮기기 (끈 만큼 무대가 따라온다) */
export function orbitPan(o, dx, dy, height) {
  const perPx = (2 * o.radius * Math.tan((FOV / 2) * DEG)) / height;
  const { right, up } = orbitAxes(o);
  for (const k of ["x", "y", "z"]) o.pan[k] += (up[k] * dy - right[k] * dx) * perPx;
}

/** 카메라 위치 · 오른쪽 · 위쪽 */
export function orbitAxes(o) {
  const sp = Math.sin(o.phi);
  const cp = Math.cos(o.phi);
  const st = Math.sin(o.theta);
  const ct = Math.cos(o.theta);
  return {
    position: { x: o.target.x + o.radius * sp * st, y: o.target.y + o.radius * cp, z: o.target.z + o.radius * sp * ct },
    right: { x: ct, y: 0, z: -st },
    up: { x: -cp * st, y: sp, z: -cp * ct },
  };
}

/** 한 프레임 진행. 아직 움직이는 중이면 true */
export function orbitStep(o) {
  o.theta += o.dTheta * DAMPING;
  o.phi = clamp(o.phi + o.dPhi * DAMPING, 1e-6, MAX_POLAR);
  const radius = clamp(o.radius * o.scale, MIN_DISTANCE, MAX_DISTANCE);
  const zoomed = Math.abs(radius - o.radius) > 1e-6;
  o.radius = radius;
  o.scale = 1;
  let left = Math.abs(o.dTheta) + Math.abs(o.dPhi);
  o.dTheta *= 1 - DAMPING;
  o.dPhi *= 1 - DAMPING;
  for (const k of ["x", "y", "z"]) {
    o.target[k] += o.pan[k] * DAMPING;
    left += Math.abs(o.pan[k]) / o.radius;
    o.pan[k] *= 1 - DAMPING;
  }
  if (left < 1e-3) {
    o.dTheta = 0;
    o.dPhi = 0;
    o.pan = { x: 0, y: 0, z: 0 };
    return zoomed;
  }
  return true;
}

/* ───────── 누른 것 찾기 ───────── */

/** 바닥에 선 기둥(중심 y축, 0~height)과 반직선 o + t·d 가 처음 만나는 t. 안 만나면 null */
export function rayCylinder(o, d, radius, height) {
  let best = null;
  const take = (t) => {
    if (t >= 0 && (best == null || t < best)) best = t;
  };
  const a = d.x * d.x + d.z * d.z;
  if (a > 1e-12) {
    const b = o.x * d.x + o.z * d.z;
    const disc = b * b - a * (o.x * o.x + o.z * o.z - radius * radius);
    if (disc >= 0) {
      for (const s of [-1, 1]) {
        const t = (-b + s * Math.sqrt(disc)) / a;
        const y = o.y + d.y * t;
        if (y >= 0 && y <= height) take(t);
      }
    }
  }
  if (Math.abs(d.y) > 1e-9) {
    for (const y of [0, height]) {
      const t = (y - o.y) / d.y;
      if (Math.hypot(o.x + d.x * t, o.z + d.z * t) <= radius) take(t);
    }
  }
  return best;
}

/** 반직선이 높이 y 인 바닥과 만나는 점. 위를 보고 있으면 null */
export function rayFloor(o, d, y) {
  if (Math.abs(d.y) < 1e-9) return null;
  const t = (y - o.y) / d.y;
  return t > 0 ? { x: o.x + d.x * t, y, z: o.z + d.z * t, t } : null;
}

/* ───────── 글자 그림판: 이름 · 숫자를 그림 한 장에 모아 한 번만 올린다 ───────── */

export const LABEL_H = 64;
export const LABEL_FONT = 44;
export const NUMBER_CELL = 96;

/**
 * 글자를 줄 단위로 채운다. labels = 테두리 있는 글자들, numbers = 1..numbers 몸 번호, widthOf(text) = 글자 폭(px)
 * cells: { key: "l:이름" | "n:3", text, kind, x, y, w, h }
 */
export function packAtlas(labels, numbers, widthOf) {
  const items = [...new Set(labels)]
    .filter(Boolean)
    .map((text) => ({ key: `l:${text}`, text, kind: "label", w: Math.ceil(widthOf(text)) + 24, h: LABEL_H }));
  const width = items.some((i) => i.w > 1024) ? 2048 : 1024;
  for (const i of items) i.w = Math.min(i.w, width);
  for (let n = 1; n <= numbers; n += 1) items.push({ key: `n:${n}`, text: String(n), kind: "number", w: NUMBER_CELL, h: NUMBER_CELL });
  let x = 0;
  let y = 0;
  let row = 0;
  const cells = [];
  for (const i of items) {
    if (x + i.w > width || (row > 0 && row !== i.h)) {
      x = 0;
      y += row;
      row = 0;
    }
    cells.push({ ...i, x, y });
    x += i.w;
    row = i.h;
  }
  return { width, height: Math.max(NUMBER_CELL, y + row), cells };
}
