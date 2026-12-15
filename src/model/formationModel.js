/**
 * 대형 편집기 데이터 도우미 (순수 함수).
 *
 * 문서 모양 (서버 Choreography 와 같음)
 *   { title, stage: { width, depth }, dancers: [{ id, name, color, memberId }],
 *     formations: [{ id, name, holdMs, transitionMs, positions: { [dancerId]: { x, y } },
 *                    curves?: { [dancerId]: { dx, dy } } }] }
 *   curves: 앞 대형 → 이 대형으로 오는 동선을 휘게 하는 값. 동선 가운데 점이
 *           직선 가운데에서 (dx, dy) 만큼 비켜 있다 (없으면 직선).
 *
 * 좌표는 미터. 관객이 보는 방향 기준으로 x 는 왼쪽→오른쪽, y 는 무대 뒤→앞(관객 쪽).
 * 문서는 바꾸지 않고 항상 새 객체를 돌려준다 (되돌리기 기록에 그대로 쌓기 위해).
 */

export const DEFAULT_STAGE = { width: 10, depth: 8 };
export const STAGE_MIN = 2;
export const STAGE_MAX = 40;
export const MAX_DANCERS = 60;
export const MAX_FORMATIONS = 200;
export const NAME_MAX = 30;
export const TITLE_MAX = 60;
export const DEFAULT_HOLD_MS = 4000;
export const DEFAULT_TRANSITION_MS = 2000;
/** 그리드 스냅 간격 (m) */
export const SNAP_STEP = 0.5;
/* 격자 한 칸 (m). 선은 무대 가운데(좌우)와 앞 가장자리(앞뒤)에서 시작, 칸에 맞추기는 반 칸씩 */
export const GRID_MIN = 0.3;
export const GRID_MAX = 2;
export const GRID_PRESETS = [
  { label: "무대 표준", value: 1 },
  { label: "발발", value: 0.5 },
];
/** 댄서 점 반지름 (m) */
export const DANCER_RADIUS = 0.3;

export const DANCER_COLORS = [
  "#ff655c",
  "#ffa94d",
  "#ffd43b",
  "#8ce99a",
  "#38d9a9",
  "#66d9e8",
  "#74c0fc",
  "#9775fa",
  "#e599f7",
  "#f8f9fa",
];

export function makeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

const round2 = (n) => Math.round(n * 100) / 100 || 0;

/* ───────── 무대 모양 ─────────
 * 좌표는 본무대 왼쪽 뒤 모서리가 (0, 0), 관객 쪽이 y 가 큰 쪽.
 *  - front · back · left · right: 무대 아래 공간 — 무대 둘레 바닥 (m, 0 이면 없음). 좌표가 음수일 수 있다
 *  - thrust: 돌출 무대 — 무대 앞 가장자리에서 관객 쪽으로 튀어나온 부분 { width, depth, offset(가운데 기준 좌우 m) }
 * 사람은 본무대 · 무대 아래 공간 · 돌출 무대를 합친 모양 안에만 둘 수 있다.
 */
export const EXTRA_MAX = 10;

const clampN = (v, min, max) => Math.min(max, Math.max(min, v));
const half = (v) => Math.round(Number(v) * 2) / 2;

export function normalizeStage(stage = {}) {
  const width = clampN(Number(stage.width) || DEFAULT_STAGE.width, STAGE_MIN, STAGE_MAX);
  const depth = clampN(Number(stage.depth) || DEFAULT_STAGE.depth, STAGE_MIN, STAGE_MAX);
  const side = (v) => clampN(half(v) || 0, 0, EXTRA_MAX);
  const t = stage.thrust;
  const thrust =
    t && Number(t.depth) > 0
      ? {
          width: clampN(half(t.width) || 2, 0.5, width),
          depth: clampN(half(t.depth), 0.5, EXTRA_MAX),
          offset: clampN(half(t.offset) || 0, -width / 2, width / 2),
        }
      : null;
  return {
    width,
    depth,
    front: side(stage.front),
    back: side(stage.back),
    left: side(stage.left),
    right: side(stage.right),
    thrust,
    grid: clampN(round2(Number(stage.grid)) || 1, GRID_MIN, GRID_MAX),
    marks: normalizeMarks(stage.marks, { width, depth, ...stage }),
  };
}

/** 격자 한 칸 (m) */
export const gridOf = (stage) => clampN(Number(stage?.grid) || 1, GRID_MIN, GRID_MAX);

/** from~to 사이(양 끝 제외)의 격자선 위치: origin 에서 step 씩 */
export function gridTicks(from, to, origin, step) {
  const out = [];
  for (let k = Math.ceil((from - origin) / step + 1e-6); origin + k * step < to - 1e-6; k += 1) out.push(round2(origin + k * step));
  return out;
}
/** 좌우 격자선 (무대 가운데에서 시작) */
export const gridXs = (stage, from, to) => gridTicks(from, to, stage.width / 2, gridOf(stage));
/** 앞뒤 격자선 (무대 앞 가장자리에서 시작) */
export const gridYs = (stage, from, to) => gridTicks(from, to, stage.depth, gridOf(stage));

/**
 * 무대 숫자 (실제 무대 바닥 숫자처럼): 앞 가장자리에 가운데 0 에서 두 칸마다,
 * 왼쪽 가장자리에 앞에서부터 두 칸마다. label = 칸 수
 */
export function distanceMarks(stage) {
  const g = gridOf(stage);
  const cx = stage.width / 2;
  const xs = [];
  for (let k = 0; k * g <= cx + 1e-6; k += 2) {
    for (const sign of k === 0 ? [1] : [-1, 1]) xs.push({ x: round2(cx + sign * k * g), label: k, key: `${sign}${k}` });
  }
  const ys = [];
  for (let k = 2; k * g <= stage.depth + 1e-6; k += 2) ys.push({ y: round2(stage.depth - k * g), label: k });
  return { xs, ys };
}

/** 칸에 맞추기: 반 칸씩 (격자선과 칸 가운데) */
export function snapPoint(p, stage) {
  const h = gridOf(stage) / 2;
  const cx = stage.width / 2;
  return {
    x: round2(cx + Math.round((p.x - cx) / h) * h),
    y: round2(stage.depth + Math.round((p.y - stage.depth) / h) * h),
  };
}

/* ───────── 무대 마킹 (바닥 테이프) ─────────
 * { id, x, y, shape, color } · 좌표는 사람 위치와 같은 무대 좌표
 */
export const MARK_MAX = 60;
export const MARK_SHAPES = [
  { value: "t", label: "T자" },
  { value: "x", label: "X자" },
  { value: "plus", label: "+자" },
  { value: "line", label: "가로선" },
  { value: "dot", label: "점" },
];
/* 무대 위 사물: 마킹과 같이 놓고 옮기고 돌린다. size 는 배율 (w · d 바닥 크기, h 높이, m 단위)
 * 계단은 높은 쪽이 무대 뒤(그림 위쪽) */
export const MARK_OBJECTS = [
  { value: "cube", label: "큐브", w: 0.6, d: 0.6, h: 0.6 },
  { value: "stairs", label: "계단", w: 1.2, d: 0.9, h: 0.6, steps: 3 },
  { value: "riser", label: "단상", w: 2, d: 1, h: 0.4 },
  { value: "pillar", label: "기둥", w: 0.5, d: 0.5, h: 2, round: true },
];
export const MARK_SIZE_MIN = 0.5;
export const MARK_SIZE_MAX = 3;
const OBJECT_BY_SHAPE = new Map(MARK_OBJECTS.map((o) => [o.value, o]));
/** 사물이면 크기 (배율 적용), 마킹이면 null */
export function markObject(mark) {
  const o = OBJECT_BY_SHAPE.get(mark?.shape);
  if (!o) return null;
  const k = mark.size || 1;
  return { ...o, w: o.w * k, d: o.d * k, h: o.h * k };
}
/** 사물 위 그 자리 바닥 높이 (사물 밖이면 0). 계단은 칸마다 */
export function floorHeightAt(marks, x, y) {
  let top = 0;
  for (const m of marks ?? []) {
    const o = markObject(m);
    if (!o) continue;
    const a = -(m.rot || 0) * (Math.PI / 180);
    const dx = x - m.x;
    const dy = y - m.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (o.round ? Math.hypot(lx, ly) > o.w / 2 : Math.abs(lx) > o.w / 2 || Math.abs(ly) > o.d / 2) continue;
    let h = o.h;
    if (o.steps) {
      // 앞(ly = d/2)이 첫 칸, 뒤로 갈수록 높아진다
      const i = Math.min(o.steps - 1, Math.floor(((o.d / 2 - ly) / o.d) * o.steps));
      h = (o.h * (i + 1)) / o.steps;
    }
    top = Math.max(top, h);
  }
  return top;
}
export const MARK_COLORS = ["#facc15", "#f5f5f5", "#ef4444", "#3b82f6", "#22c55e", "#ec4899"];
const MARK_SHAPE_SET = new Set([...MARK_SHAPES, ...MARK_OBJECTS].map((s) => s.value));
const HEX_RE = /^#[0-9a-f]{6}$/i;

function normalizeMarks(marks, stage) {
  if (!Array.isArray(marks)) return [];
  const b = stageShape(stage).bounds;
  const seen = new Set();
  const out = [];
  for (const m of marks) {
    if (out.length >= MARK_MAX) break;
    const id = String(m?.id ?? "");
    if (!id || seen.has(id)) continue;
    const x = Number(m.x);
    const y = Number(m.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    seen.add(id);
    out.push({
      id,
      x: round2(clampN(x, b.x0, b.x1)),
      y: round2(clampN(y, b.y0, b.y1)),
      shape: MARK_SHAPE_SET.has(m.shape) ? m.shape : "t",
      color: HEX_RE.test(String(m.color ?? "")) ? String(m.color).toLowerCase() : MARK_COLORS[0],
      rot: (((Math.round(Number(m.rot) || 0) % 360) + 360) % 360),
      ...(OBJECT_BY_SHAPE.has(m.shape) && Number(m.size) && Number(m.size) !== 1
        ? { size: round2(clampN(Number(m.size), MARK_SIZE_MIN, MARK_SIZE_MAX)) }
        : {}),
    });
  }
  return out;
}

/** 마킹 목록을 통째로 바꾼다 (자리는 무대 범위 안으로) */
export function setMarks(doc, marks) {
  return { ...doc, stage: { ...doc.stage, marks: normalizeMarks(marks, doc.stage) } };
}

export function addMark(doc, point, shape, color) {
  const marks = doc.stage.marks ?? [];
  if (marks.length >= MARK_MAX) return { doc, id: null };
  const id = makeId("m");
  return { doc: setMarks(doc, [...marks, { id, x: point.x, y: point.y, shape, color }]), id };
}

export function updateMark(doc, id, patch) {
  return setMarks(
    doc,
    (doc.stage.marks ?? []).map((m) => (m.id === id ? { ...m, ...patch } : m)),
  );
}

export function removeMark(doc, id) {
  return setMarks(
    doc,
    (doc.stage.marks ?? []).filter((m) => m.id !== id),
  );
}

/**
 * 그리기 · 자리 계산용 모양
 *  floor: 무대 아래 공간을 포함한 바닥 사각형 (없으면 null)
 *  bounds: 사람이 갈 수 있는 전체를 감싼 사각형 { x0, y0, x1, y1 }
 */
export function stageShape(stage) {
  const { width, depth } = stage;
  const side = (v) => Math.max(0, Number(v) || 0);
  const front = side(stage.front);
  const back = side(stage.back);
  const left = side(stage.left);
  const right = side(stage.right);
  const t = stage.thrust && stage.thrust.depth > 0 ? stage.thrust : null;
  const thrust = t
    ? (() => {
        const w = Math.min(width, t.width);
        const x = clampN(width / 2 + (t.offset || 0) - w / 2, 0, width - w);
        return { x, width: w, depth: t.depth };
      })()
    : null;
  const floorRect = { x0: 0 - left, y0: 0 - back, x1: width + right, y1: depth + front };
  const hasFloor = front + back + left + right > 0;
  const bounds = { ...floorRect, y1: Math.max(floorRect.y1, depth + (thrust?.depth ?? 0)) };
  return {
    width,
    depth,
    front,
    back,
    left,
    right,
    thrust,
    floor: hasFloor ? floorRect : null,
    bounds,
  };
}

/** 본무대 + 돌출 무대 윤곽 점들 (저장 좌표) */
export function stageOutline(shape) {
  const { width, depth, thrust: t } = shape;
  return t
    ? [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: depth },
        { x: t.x + t.width, y: depth },
        { x: t.x + t.width, y: depth + t.depth },
        { x: t.x, y: depth + t.depth },
        { x: t.x, y: depth },
        { x: 0, y: depth },
      ]
    : [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: depth },
        { x: 0, y: depth },
      ];
}

/** 작은 미리보기용: viewBox · 바닥 윤곽 점 문자열 · 무대 아래 사각형 */
export function stageFloor(stage) {
  const shape = stageShape(stage);
  const b = shape.bounds;
  const f = shape.floor;
  return {
    viewBox: `${b.x0} ${b.y0} ${b.x1 - b.x0} ${b.y1 - b.y0}`,
    outline: stageOutline(shape)
      .map((p) => `${p.x},${p.y}`)
      .join(" "),
    front: f ? { x: f.x0, y: f.y0, w: f.x1 - f.x0, h: f.y1 - f.y0 } : null,
  };
}

/** 무대 모양 밖이면 가장 가까운 안쪽으로 */
export function clampToStage(point, stage) {
  const shape = stageShape(stage);
  const b = shape.bounds;
  let x = clampN(point.x, b.x0, b.x1);
  let y = clampN(point.y, b.y0, b.y1);
  // 무대 아래 공간(없으면 본무대) 사각형
  const r = shape.floor ?? { x0: 0, y0: 0, x1: shape.width, y1: shape.depth };
  const t = shape.thrust;
  const inRect = x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  const inThrust = t && x >= t.x && x <= t.x + t.width && y >= shape.depth && y <= shape.depth + t.depth;
  if (!inRect && !inThrust) {
    // 바닥 사각형 안으로 당기기 vs 돌출 무대 안으로 옮기기 중 가까운 쪽
    let best = { x: clampN(x, r.x0, r.x1), y: clampN(y, r.y0, r.y1) };
    if (t) {
      const c = { x: clampN(x, t.x, t.x + t.width), y: clampN(y, shape.depth, shape.depth + t.depth) };
      if (Math.hypot(c.x - x, c.y - y) < Math.hypot(best.x - x, best.y - y)) best = c;
    }
    x = best.x;
    y = best.y;
  }
  return { x: round2(x), y: round2(y) };
}

export function nextDancerColor(dancers) {
  return DANCER_COLORS[dancers.length % DANCER_COLORS.length];
}

/** n 명을 무대 가운데에 줄 맞춰 세운 좌표 (한 줄 최대 6명, 1.5m 간격) */
export function spreadPositions(count, stage) {
  const perRow = Math.min(6, Math.max(1, count));
  const rows = Math.ceil(count / perRow);
  const gapX = Math.min(1.5, stage.width / (perRow + 1));
  const gapY = Math.min(1.5, stage.depth / (rows + 1));
  const result = [];
  for (let i = 0; i < count; i += 1) {
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? count - row * perRow : perRow;
    const col = i % perRow;
    const x = stage.width / 2 + (col - (inRow - 1) / 2) * gapX;
    const y = stage.depth / 2 + (row - (rows - 1) / 2) * gapY;
    result.push(clampToStage({ x, y }, stage));
  }
  return result;
}

/** 이미 선 사람들과 겹치지 않는 빈 자리 (가운데에서 가까운 순으로 찾음) */
export function findFreeSpot(occupied, stage, minGap = 0.9) {
  const margin = Math.min(1, stage.width / 4, stage.depth / 4);
  const candidates = [];
  for (let x = margin; x <= stage.width - margin + 1e-6; x += SNAP_STEP) {
    for (let y = margin; y <= stage.depth - margin + 1e-6; y += SNAP_STEP) {
      candidates.push({ x, y });
    }
  }
  const cx = stage.width / 2;
  const cy = stage.depth / 2;
  candidates.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
  const free = candidates.find((c) =>
    occupied.every((o) => Math.hypot(o.x - c.x, o.y - c.y) >= minGap),
  );
  return clampToStage(free ?? { x: cx, y: cy }, stage);
}

export function createFormation(name = "", positions = {}) {
  return {
    id: makeId("f"),
    name,
    holdMs: DEFAULT_HOLD_MS,
    transitionMs: DEFAULT_TRANSITION_MS,
    positions,
  };
}

/** 새 안무: 넘겨준 사람들을 줄 세운 대형 하나로 시작 */
export function createInitialDoc(title, people = []) {
  const stage = { ...DEFAULT_STAGE };
  const dancers = people.slice(0, MAX_DANCERS).map((person, i) => ({
    id: makeId("d"),
    name: String(person.name || `인원 ${i + 1}`).slice(0, NAME_MAX),
    color: DANCER_COLORS[i % DANCER_COLORS.length],
    memberId: person.memberId ?? null,
  }));
  const spots = spreadPositions(dancers.length, stage);
  const positions = Object.fromEntries(dancers.map((d, i) => [d.id, spots[i]]));
  return { title, stage, dancers, formations: [createFormation("", positions)] };
}

/** 저장·비교에 쓰는 편집 대상만 */
export function pickDoc(choreo) {
  return {
    title: choreo.title,
    audioAssetId: choreo.audioAssetId ?? null,
    bpm: cleanBpm(choreo.bpm),
    beatOffsetMs: Math.max(0, Math.round(Number(choreo.beatOffsetMs) || 0)),
    tempoChanges: Array.isArray(choreo.tempoChanges)
      ? choreo.tempoChanges
          .filter((c) => cleanBpm(c?.bpm) && Number.isFinite(Number(c?.atMs)))
          .map((c) => ({
            atMs: Math.round(Number(c.atMs)),
            bpm: cleanBpm(c.bpm),
            offsetMs: Number.isFinite(Number(c.offsetMs)) ? Math.round(Number(c.offsetMs)) : Math.round(Number(c.atMs)),
          }))
          .sort((a, b) => a.atMs - b.atMs)
      : [],
    stage: normalizeStage({ ...DEFAULT_STAGE, ...(choreo.stage || {}) }),
    dancers: Array.isArray(choreo.dancers) ? choreo.dancers : [],
    formations:
      Array.isArray(choreo.formations) && choreo.formations.length > 0
        ? choreo.formations
        : [createFormation()],
  };
}

export function formationLabel(formation, index) {
  return formation?.name ? formation.name : `대형 ${index + 1}`;
}

/* ───────── 인원 ───────── */

/**
 * 인원 추가. 모든 대형에 빈 자리를 찾아 넣는다.
 * @param {{ name: string, memberId?: string|null }[]} people
 * @returns {{ doc, addedIds: string[] }}
 */
export function addDancers(doc, people) {
  const room = MAX_DANCERS - doc.dancers.length;
  const list = people.slice(0, Math.max(0, room));
  if (list.length === 0) return { doc, addedIds: [] };
  const dancers = [...doc.dancers];
  const added = [];
  for (const person of list) {
    const dancer = {
      id: makeId("d"),
      name: String(person.name || "이름 없음").slice(0, NAME_MAX),
      color: nextDancerColor(dancers),
      memberId: person.memberId ?? null,
    };
    dancers.push(dancer);
    added.push(dancer);
  }
  const formations = doc.formations.map((formation) => {
    const positions = { ...formation.positions };
    for (const dancer of added) {
      positions[dancer.id] = findFreeSpot(Object.values(positions), doc.stage);
    }
    return { ...formation, positions };
  });
  return { doc: { ...doc, dancers, formations }, addedIds: added.map((d) => d.id) };
}

export function removeDancers(doc, ids) {
  const drop = new Set(ids);
  if (drop.size === 0) return doc;
  return {
    ...doc,
    dancers: doc.dancers.filter((d) => !drop.has(d.id)),
    formations: doc.formations.map((formation) => {
      const positions = {};
      for (const [id, p] of Object.entries(formation.positions)) {
        if (!drop.has(id)) positions[id] = p;
      }
      if (!formation.curves) return { ...formation, positions };
      const curves = {};
      for (const [id, c] of Object.entries(formation.curves)) {
        if (!drop.has(id)) curves[id] = c;
      }
      return { ...formation, positions, curves };
    }),
  };
}

export function updateDancers(doc, ids, patch) {
  const target = new Set(ids);
  return {
    ...doc,
    dancers: doc.dancers.map((d) => (target.has(d.id) ? { ...d, ...patch } : d)),
  };
}

/* ───────── 배치 ───────── */

/* ───────── 3D 보기: 보는 방향 · 몸 높이 ─────────
 * positions[dancerId] 에 facing(도, 0 = 관객 쪽, 90 = 관객이 볼 때 오른쪽) · level(0 서기 · 1 숙이기 · 2 앉기 · 3 눕기)
 * 기본값(0)은 넣지 않는다 */
export const LEVELS = [
  { value: 0, label: "서기" },
  { value: 1, label: "숙이기" },
  { value: 2, label: "앉기" },
  { value: 3, label: "눕기" },
];
export const NOTE_MAX = 500;

/** 위치에 붙은 방향 · 높이만 */
export function poseOf(p) {
  const pose = {};
  if (p?.facing) pose.facing = p.facing;
  if (p?.level) pose.level = p.level;
  return pose;
}

const normAngle = (deg) => ((Math.round(deg) % 360) + 360) % 360;

/** 고른 사람들의 방향 · 높이 바꾸기. patch: { facing?: 도, turn?: 더할 도, level? } */
export function setPose(doc, formationIndex, ids, patch) {
  const formations = doc.formations.map((formation, i) => {
    if (i !== formationIndex) return formation;
    const positions = { ...formation.positions };
    for (const id of ids) {
      const p = positions[id];
      if (!p) continue;
      const next = { ...p };
      const facing = patch.facing != null ? patch.facing : patch.turn != null ? (p.facing || 0) + patch.turn : null;
      if (facing != null) {
        const f = normAngle(facing);
        if (f) next.facing = f;
        else delete next.facing;
      }
      if (patch.level != null) {
        if (patch.level > 0) next.level = Math.min(LEVELS.length - 1, Math.round(patch.level));
        else delete next.level;
      }
      positions[id] = next;
    }
    return { ...formation, positions };
  });
  return { ...doc, formations };
}

/** 고른 사람들의 공통 값 (다르면 null) */
export function sharedPose(positions, ids) {
  const list = ids.map((id) => positions?.[id]).filter(Boolean);
  if (list.length === 0) return { facing: null, level: null };
  const same = (key) => (list.every((p) => (p[key] || 0) === (list[0][key] || 0)) ? list[0][key] || 0 : null);
  return { facing: same("facing"), level: same("level") };
}

/** 대형 메모 (한 대형에 하나) */
export function setNote(doc, formationIndex, note) {
  const text = String(note ?? "").slice(0, NOTE_MAX);
  return {
    ...doc,
    formations: doc.formations.map((f, i) => (i === formationIndex ? { ...f, note: text } : f)),
  };
}

/** 한 대형에서 여러 명 위치를 한꺼번에 바꾼다. moves: { [dancerId]: {x,y} } */
export function setPositions(doc, formationIndex, moves) {
  const formations = doc.formations.map((formation, i) => {
    if (i !== formationIndex) return formation;
    const positions = { ...formation.positions };
    // 자리만 옮기고 방향 · 높이는 그대로 (넘겨준 값에 있으면 그것으로)
    for (const [id, p] of Object.entries(moves)) {
      positions[id] = { ...poseOf(positions[id]), ...poseOf(p), ...clampToStage(p, doc.stage) };
    }
    return { ...formation, positions };
  });
  return { ...doc, formations };
}

/**
 * 무대 크기 · 모양 변경: 사람 · 마킹은 무대 가운데 기준으로 그대로 두고,
 * 무대 밖으로 나간 것만 안쪽으로
 */
export function resizeStage(doc, stage) {
  const sized = normalizeStage({ ...stage, marks: [] });
  const dx = (sized.width - doc.stage.width) / 2;
  const dy = (sized.depth - doc.stage.depth) / 2;
  const shift = (p) => ({ x: p.x + dx, y: p.y + dy });
  const next = normalizeStage({ ...stage, marks: (doc.stage.marks ?? []).map((m) => ({ ...m, ...shift(m) })) });
  return {
    ...doc,
    stage: next,
    formations: doc.formations.map((formation) => ({
      ...formation,
      positions: Object.fromEntries(
        Object.entries(formation.positions).map(([id, p]) => [id, clampToStage(shift(p), next)]),
      ),
    })),
  };
}

/* ───────── 대형 ───────── */

/** index 뒤에 그 대형을 복사해 넣는다 */
export function duplicateFormation(doc, index) {
  if (doc.formations.length >= MAX_FORMATIONS) return doc;
  const source = doc.formations[index];
  const copy = {
    ...createFormation(""),
    holdMs: source.holdMs,
    transitionMs: source.transitionMs,
    positions: { ...source.positions },
  };
  const formations = [...doc.formations];
  formations.splice(index + 1, 0, copy);
  return { ...doc, formations };
}

export function removeFormation(doc, index) {
  if (doc.formations.length <= 1) return doc;
  return { ...doc, formations: doc.formations.filter((_, i) => i !== index) };
}

export function moveFormation(doc, from, to) {
  if (to < 0 || to >= doc.formations.length || from === to) return doc;
  const formations = [...doc.formations];
  const [item] = formations.splice(from, 1);
  formations.splice(to, 0, item);
  return { ...doc, formations };
}

export function renameFormation(doc, index, name) {
  return {
    ...doc,
    formations: doc.formations.map((f, i) =>
      i === index ? { ...f, name: String(name).slice(0, NAME_MAX) } : f,
    ),
  };
}

/* ───────── 시간 (타임라인) ─────────
 * 대형은 빈틈 없이 이어진다: 대형 i 는 start_i 부터 holdMs 동안.
 *   start_0 = 0,  start_i = start_{i-1} + hold_{i-1}
 * 대형이 바뀌는 순간부터 짧게(최대 MOVE_MS, 대형 길이의 절반까지) 앞 대형 → 이 대형으로
 * 스윽 움직이고(arrive 에 도착), 나머지 시간은 그 자리에 머문다.
 * (저장된 transitionMs 는 더 이상 쓰지 않는다)
 */
export const MIN_HOLD_MS = 250;
export const MAX_HOLD_MS = 10 * 60 * 1000;
export const MOVE_MS = 800;

const holdOf = (f) => Math.max(0, Number(f?.holdMs) || 0);

/** 대형마다 { start, end, arrive(자리에 다 도착한 때) } */
export function formationTimes(doc) {
  const times = [];
  let cursor = 0;
  doc.formations.forEach((formation, i) => {
    const start = cursor;
    const end = start + holdOf(formation);
    const arrive = i === 0 ? start : start + Math.min(MOVE_MS, (end - start) / 2);
    times.push({ start, end, arrive });
    cursor = end;
  });
  return times;
}

export function totalDurationMs(doc) {
  const times = formationTimes(doc);
  return times.length ? times[times.length - 1].end : 0;
}

export const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

/**
 * 시간 t 에 무대가 어떤 모습인지.
 * @returns {{ index: number, moving: boolean, fromIndex: number|null, progress: number }}
 *   moving 이면 fromIndex → index 로 progress(0~1) 만큼 이동 중
 */
export function stateAt(doc, t, times = formationTimes(doc)) {
  const last = times.length - 1;
  for (let i = 0; i <= last; i += 1) {
    const { start, end, arrive } = times[i];
    if (t >= end && i !== last) continue;
    if (i > 0 && t < arrive) {
      const span = arrive - start;
      const progress = span > 0 ? Math.min(1, Math.max(0, (t - start) / span)) : 1;
      return { index: i, moving: true, fromIndex: i - 1, progress };
    }
    return { index: i, moving: false, fromIndex: null, progress: 1 };
  }
  return { index: 0, moving: false, fromIndex: null, progress: 1 };
}

/* ───────── 휜 동선 (3차 베지어) ─────────
 * curves[dancerId] = { dx, dy }              → 점 1개: 곡선 가운데 점이 직선 가운데에서 비켜 난 정도
 * curves[dancerId] = { dx, dy, dx2, dy2 }    → 점 2개: 1/3, 2/3 지점이 직선의 1/3, 2/3 지점에서 비켜 난 정도
 */

/** 이만큼보다 덜 휘면 직선으로 본다 (m) */
export const CURVE_SNAP = 0.08;

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** 점 2개로 휘었는지 */
export const isTwoPointCurve = (bend) => Boolean(bend) && bend.dx2 != null && bend.dy2 != null;

/** 곡선이 지나가야 할 점들 (저장 좌표). 점 1개면 [가운데], 2개면 [1/3, 2/3] */
export function curveAnchors(a, b, bend) {
  if (isTwoPointCurve(bend)) {
    const s1 = lerp(a, b, 1 / 3);
    const s2 = lerp(a, b, 2 / 3);
    return [
      { x: s1.x + bend.dx, y: s1.y + bend.dy },
      { x: s2.x + bend.dx2, y: s2.y + bend.dy2 },
    ];
  }
  const mid = lerp(a, b, 0.5);
  return [{ x: mid.x + (bend?.dx ?? 0), y: mid.y + (bend?.dy ?? 0) }];
}

/** 동선 a→b 의 3차 베지어 조절점 두 개 */
export function curveControls(a, b, bend) {
  if (isTwoPointCurve(bend)) {
    // B(1/3) = Q1, B(2/3) = Q2 가 되게 푼 값
    const [q1, q2] = curveAnchors(a, b, bend);
    const r1 = { x: 27 * q1.x - 8 * a.x - b.x, y: 27 * q1.y - 8 * a.y - b.y };
    const r2 = { x: 27 * q2.x - a.x - 8 * b.x, y: 27 * q2.y - a.y - 8 * b.y };
    return [
      { x: (2 * r1.x - r2.x) / 18, y: (2 * r1.y - r2.y) / 18 },
      { x: (2 * r2.x - r1.x) / 18, y: (2 * r2.y - r1.y) / 18 },
    ];
  }
  // 2차 베지어(가운데 점 = (a + 2q + b) / 4) 를 3차로 옮긴 것
  const mid = lerp(a, b, 0.5);
  const q = bend ? { x: mid.x + bend.dx * 2, y: mid.y + bend.dy * 2 } : mid;
  return [lerp(a, q, 2 / 3), lerp(b, q, 2 / 3)];
}

/** 3차 베지어 위 t(0~1) 지점 */
export function cubicPoint(a, c1, c2, b, t) {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return {
    x: w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
    y: w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y,
  };
}

/** 동선 a→b 위 t 지점 */
export function curvePointAt(a, b, bend, t) {
  const [c1, c2] = curveControls(a, b, bend);
  return cubicPoint(a, c1, c2, b, t);
}

/**
 * 대형 index 로 오는 dancerId 의 동선을 휘게 한다. bend 가 null 이거나 아주 작으면 직선.
 * 곡선이 지나는 점은 무대 안에 있게 맞춘다.
 */
export function setCurve(doc, index, dancerId, bend) {
  const formation = doc.formations[index];
  const prev = doc.formations[index - 1];
  if (!formation || !prev) return doc;
  const a = prev.positions[dancerId];
  const b = formation.positions[dancerId];
  const curves = { ...(formation.curves ?? {}) };
  const two = isTwoPointCurve(bend);
  const small = (dx, dy) => Math.hypot(dx, dy) < CURVE_SNAP;
  // 점 2개는 직선 위에 있어도 남긴다 (곧게는 꾹 누르기로)
  if (!a || !b || !bend || (!two && small(bend.dx, bend.dy))) {
    delete curves[dancerId];
  } else if (two) {
    const s1 = lerp(a, b, 1 / 3);
    const s2 = lerp(a, b, 2 / 3);
    const q1 = clampToStage({ x: s1.x + bend.dx, y: s1.y + bend.dy }, doc.stage);
    const q2 = clampToStage({ x: s2.x + bend.dx2, y: s2.y + bend.dy2 }, doc.stage);
    curves[dancerId] = {
      dx: round2(q1.x - s1.x),
      dy: round2(q1.y - s1.y),
      dx2: round2(q2.x - s2.x),
      dy2: round2(q2.y - s2.y),
    };
  } else {
    const mid = lerp(a, b, 0.5);
    const peak = clampToStage({ x: mid.x + bend.dx, y: mid.y + bend.dy }, doc.stage);
    curves[dancerId] = { dx: round2(peak.x - mid.x), dy: round2(peak.y - mid.y) };
  }
  const formations = [...doc.formations];
  formations[index] = { ...formation, curves };
  return { ...doc, formations };
}

/** 동선(직선 또는 점 1개)을 같은 모양 그대로 점 2개로 나눈다 */
export function splitCurve(doc, index, dancerId) {
  const formation = doc.formations[index];
  const prev = doc.formations[index - 1];
  const bend = formation?.curves?.[dancerId] ?? null;
  if (!prev || isTwoPointCurve(bend)) return doc;
  const a = prev.positions[dancerId];
  const b = formation.positions[dancerId];
  if (!a || !b) return doc;
  const p1 = curvePointAt(a, b, bend, 1 / 3);
  const p2 = curvePointAt(a, b, bend, 2 / 3);
  const s1 = lerp(a, b, 1 / 3);
  const s2 = lerp(a, b, 2 / 3);
  return setCurve(doc, index, dancerId, {
    dx: p1.x - s1.x,
    dy: p1.y - s1.y,
    dx2: p2.x - s2.x,
    dy2: p2.y - s2.y,
  });
}

/** 이동 중인 위치 (부드럽게 가속·감속). curves 가 있으면 휜 길을 따라간다 */
export function interpolatePositions(from, to, progress, curves) {
  const p = easeInOut(progress);
  const result = {};
  for (const [id, b] of Object.entries(to)) {
    const a = from[id];
    if (!a) {
      result[id] = b;
      continue;
    }
    const bend = curves?.[id];
    const point = bend ? curvePointAt(a, b, bend, p) : lerp(a, b, p);
    // 3D 보기: 방향은 짧은 쪽으로 돌고, 높이는 천천히 바뀐다
    const fa = a.facing || 0;
    const fb = b.facing || 0;
    if (fa || fb) {
      const diff = ((((fb - fa) % 360) + 540) % 360) - 180;
      point.facing = (fa + diff * p + 360) % 360;
    }
    if (a.level || b.level) point.level = (a.level || 0) + ((b.level || 0) - (a.level || 0)) * p;
    result[id] = point;
  }
  return result;
}

export function setFormationTiming(doc, index, patch) {
  return {
    ...doc,
    formations: doc.formations.map((f, i) => {
      if (i !== index) return f;
      const next = { ...f };
      if (patch.holdMs != null) {
        next.holdMs = Math.round(Math.min(MAX_HOLD_MS, Math.max(MIN_HOLD_MS, patch.holdMs)));
      }
      return next;
    }),
  };
}

export function formatTime(ms) {
  const total = Math.max(0, ms) / 1000;
  const min = Math.floor(total / 60);
  const sec = total - min * 60;
  return `${min}:${sec.toFixed(1).padStart(4, "0")}`;
}

/** 재생 설정 */
export const RATE_MIN = 0.25;
export const RATE_MAX = 2;
export const RATE_STEP = 0.05;
/** 빠른 선택 버튼 */
export const RATE_PRESETS = [0.5, 0.75, 1, 1.25, 1.5];

/** 배속을 허용 범위 · 0.05 단위로 맞춘다 */
export function clampRate(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  const stepped = Math.round(n / RATE_STEP) * RATE_STEP;
  return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, stepped)) * 100) / 100;
}

/** 1 → "1x", 0.85 → "0.85x" */
export function formatRate(value) {
  return `${Number(value.toFixed(2))}x`;
}

/** 재생 전 카운트: 박자(BPM)가 있으면 박 수, 없으면 초.
 * COUNT_5678 은 "5, 6, 7, 8" 하고 바로 시작 (4번 세되 5부터 부른다) */
export const COUNT_5678 = 5678;
export const COUNTDOWN_OPTIONS = [0, 4, 8, COUNT_5678];

/** 카운트 몇 번 세는지 */
export function countInLength(option) {
  return option === COUNT_5678 ? 4 : Math.max(0, Number(option) || 0);
}

/** k 번째(0부터) 카운트에 보여 줄 숫자. 일반은 남은 수(4·3·2·1), 5678 은 5·6·7·8 */
export function countInNumber(option, k) {
  const n = countInLength(option);
  return option === COUNT_5678 ? 5 + k : n - k;
}

/** 설정 칸 · 칩에 쓸 이름 */
export function countInLabel(option, unit) {
  if (!option) return "끔";
  return option === COUNT_5678 ? "5·6·7·8" : `${option}${unit}`;
}

/* ───────── 박자 (8카운트) ─────────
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

export function beatIndexAt(timeMs, bpm, offsetMs) {
  return Math.floor((timeMs - offsetMs) / beatLengthMs(bpm) + 1e-6);
}

export function beatTime(index, bpm, offsetMs) {
  return offsetMs + index * beatLengthMs(bpm);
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

/* ───────── 템포 구간 ─────────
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

/* ───────── 프리셋 대형 ─────────
 * 모양은 "칸" 단위(옆 사람과 1칸)로 만들고, 무대에 맞춰 줄이거나(최대 PRESET_GAP m) 가운데에 놓는다.
 * y 가 클수록 관객 쪽(앞).
 */

/** 옆 사람과 이 간격보다 넓게는 벌리지 않는다 (m) */
const PRESET_GAP = 1.2;
/** 무대 가장자리 여백 (m) */
const PRESET_MARGIN = 0.5;

/** 한 줄 k 명의 x (가운데 0) */
const rowOf = (k) => Array.from({ length: k }, (_, i) => i - (k - 1) / 2);

/** 앞→뒤 줄 크기대로 세운다. stagger 면 같은 크기 줄은 반 칸씩 엇갈린다 */
function rowsShape(sizes, { stagger = false, rowGap = 1 } = {}) {
  const spots = [];
  sizes.forEach((k, r) => {
    const shift = stagger && r % 2 === 1 && k === sizes[0] ? 0.5 : 0;
    rowOf(k).forEach((x) => spots.push({ x: x + shift, y: -r * rowGap }));
  });
  return spots;
}

/** n 을 rows 줄로, 줄마다 1명 이하 차이가 나게 나누는 모든 경우 (앞→뒤) */
function evenSplits(n, rows) {
  if (rows > n) return [];
  const base = Math.floor(n / rows);
  const extra = n - base * rows;
  const result = [];
  const pick = (left, acc) => {
    if (acc.length === rows) {
      if (left === 0) result.push(acc);
      return;
    }
    for (const add of [1, 0]) {
      if (add > left) continue;
      pick(left - add, [...acc, base + add]);
    }
  };
  pick(extra, []);
  return result;
}

/** 앞쪽부터 1, 2, 3 … 명씩. 남는 사람은 뒷줄부터 한 명씩 더한다 (1·2·3 + 1 → 1·2·4) */
function pyramidSizes(n) {
  const sizes = [];
  let total = 0;
  for (let k = 1; total + k <= n; k += 1) {
    sizes.push(k);
    total += k;
  }
  let left = n - total;
  for (let r = sizes.length - 1; left > 0; r = r === 0 ? sizes.length - 1 : r - 1) {
    sizes[r] += 1;
    left -= 1;
  }
  return sizes;
}

/** 마름모: 가운데에서 가까운 격자점부터 (|x|+|y| 가 작은 순, 같으면 앞·가운데 먼저) */
function diamondShape(n) {
  const k = Math.ceil(Math.sqrt(n)) + 1;
  const points = [];
  for (let i = -k; i <= k; i += 1) {
    for (let j = -k; j <= k; j += 1) points.push({ i, j });
  }
  points.sort(
    (a, b) =>
      Math.abs(a.i) + Math.abs(a.j) - (Math.abs(b.i) + Math.abs(b.j)) || b.j - a.j || Math.abs(a.i) - Math.abs(b.i),
  );
  return points.slice(0, n).map(({ i, j }) => ({ x: i, y: j * 0.8 }));
}

const label = (sizes) => sizes.join("·");

/**
 * 카테고리 → 모양 → (인원수에 따라) 여러 가지.
 * variants(n) 은 [{ key, label, spots(칸 단위) }]. 인원수에 안 맞으면 빈 배열.
 */
export const PRESET_CATEGORIES = [
  {
    id: "rows",
    label: "줄",
    presets: [
      { id: "line", label: "한 줄", variants: (n) => [{ key: "1", label: "", spots: rowsShape([n]) }] },
      {
        id: "column",
        label: "세로 한 줄",
        variants: (n) => (n < 2 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((y) => ({ x: 0, y: -y - (n - 1) / 2 })) }]),
      },
      {
        id: "twoRows",
        label: "두 줄",
        variants: (n) =>
          n < 3 ? [] : evenSplits(n, 2).map((s) => ({ key: label(s), label: `앞 ${s[0]} · 뒤 ${s[1]}`, spots: rowsShape(s) })),
      },
      {
        id: "twoRowsStagger",
        label: "두 줄 엇갈림",
        variants: (n) =>
          n < 4
            ? []
            : evenSplits(n, 2).map((s) => ({
                key: label(s),
                label: `앞 ${s[0]} · 뒤 ${s[1]}`,
                spots: rowsShape(s, { stagger: true }),
              })),
      },
      {
        id: "threeRows",
        label: "세 줄",
        variants: (n) =>
          n < 5 ? [] : evenSplits(n, 3).map((s) => ({ key: label(s), label: `앞부터 ${label(s)}`, spots: rowsShape(s, { stagger: true }) })),
      },
    ],
  },
  {
    id: "triangle",
    label: "V · 삼각",
    presets: [
      {
        id: "v",
        label: "V자",
        variants: (n) =>
          n < 3 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((x) => ({ x, y: -Math.abs(x) * 0.7 })) }],
      },
      {
        id: "invV",
        label: "역V자",
        variants: (n) =>
          n < 3 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((x) => ({ x, y: Math.abs(x) * 0.7 })) }],
      },
      {
        id: "pyramid",
        label: "피라미드",
        variants: (n) => {
          if (n < 3) return [];
          const s = pyramidSizes(n);
          return [{ key: label(s), label: `앞부터 ${label(s)}`, spots: rowsShape(s) }];
        },
      },
      {
        id: "invPyramid",
        label: "역피라미드",
        variants: (n) => {
          if (n < 3) return [];
          const s = pyramidSizes(n).reverse();
          return [{ key: label(s), label: `앞부터 ${label(s)}`, spots: rowsShape(s) }];
        },
      },
    ],
  },
  {
    id: "diagonal",
    label: "사선",
    presets: [
      {
        id: "diagRight",
        label: "대각선 ↘",
        variants: (n) => (n < 2 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((t) => ({ x: t * 0.8, y: t * 0.6 })) }]),
      },
      {
        id: "diagLeft",
        label: "대각선 ↙",
        variants: (n) => (n < 2 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((t) => ({ x: -t * 0.8, y: t * 0.6 })) }]),
      },
      {
        id: "zigzag",
        label: "지그재그",
        variants: (n) =>
          n < 3
            ? []
            : [
                { key: "a", label: "왼쪽 끝 앞", spots: rowOf(n).map((x, i) => ({ x, y: i % 2 === 0 ? 0 : -0.8 })) },
                { key: "b", label: "왼쪽 끝 뒤", spots: rowOf(n).map((x, i) => ({ x, y: i % 2 === 0 ? -0.8 : 0 })) },
              ],
      },
    ],
  },
  {
    id: "round",
    label: "원 · 곡선",
    presets: [
      {
        id: "circle",
        label: "원",
        variants: (n) => {
          if (n < 3) return [];
          const r = n / (2 * Math.PI);
          const ring = (count, offset) =>
            Array.from({ length: count }, (_, i) => {
              const a = Math.PI / 2 + offset + (2 * Math.PI * i) / count;
              return { x: Math.cos(a) * Math.max(r, 0.8), y: Math.sin(a) * Math.max(r, 0.8) };
            });
          const list = [{ key: "ring", label: "", spots: ring(n, 0) }];
          if (n >= 5) {
            // 가운데 한 명 + 둘레
            const outer = n - 1;
            const ro = Math.max(outer / (2 * Math.PI), 1);
            list.push({
              key: "center",
              label: "가운데 1명",
              spots: [
                { x: 0, y: 0 },
                ...Array.from({ length: outer }, (_, i) => {
                  const a = Math.PI / 2 + Math.PI / outer + (2 * Math.PI * i) / outer;
                  return { x: Math.cos(a) * ro, y: Math.sin(a) * ro };
                }),
              ],
            });
          }
          return list;
        },
      },
      {
        id: "arcBack",
        label: "반원 (관객 감싸기)",
        variants: (n) => {
          if (n < 3) return [];
          const r = Math.max((n - 1) / Math.PI, 1);
          return [
            {
              key: "1",
              label: "",
              spots: Array.from({ length: n }, (_, i) => {
                const a = Math.PI * (i / (n - 1));
                return { x: -Math.cos(a) * r, y: -Math.sin(a) * r };
              }),
            },
          ];
        },
      },
      {
        id: "arcFront",
        label: "아치 (앞으로 볼록)",
        variants: (n) => {
          if (n < 3) return [];
          const r = Math.max((n - 1) / Math.PI, 1);
          return [
            {
              key: "1",
              label: "",
              spots: Array.from({ length: n }, (_, i) => {
                const a = Math.PI * (i / (n - 1));
                return { x: -Math.cos(a) * r, y: Math.sin(a) * r };
              }),
            },
          ];
        },
      },
    ],
  },
  {
    id: "block",
    label: "블록",
    presets: [
      {
        id: "grid",
        label: "바둑판",
        variants: (n) => {
          if (n < 4) return [];
          const list = [];
          const around = Math.round(Math.sqrt(n));
          for (let cols = Math.max(2, around - 1); cols <= Math.min(n - 1, around + 1); cols += 1) {
            const rows = Math.ceil(n / cols);
            const sizes = Array.from({ length: rows }, (_, r) => Math.min(cols, n - r * cols));
            list.push({ key: `${cols}`, label: `${cols}열 × ${rows}줄`, spots: rowsShape(sizes) });
          }
          return list;
        },
      },
      {
        id: "checker",
        label: "체커 (엇갈림)",
        variants: (n) => {
          if (n < 5) return [];
          const list = [];
          const around = Math.round(Math.sqrt(n));
          for (let cols = Math.max(2, around - 1); cols <= Math.min(n - 1, around + 1); cols += 1) {
            // 줄마다 cols, cols-1 번갈아
            const sizes = [];
            let left = n;
            for (let r = 0; left > 0; r += 1) {
              const take = Math.min(r % 2 === 0 ? cols : cols - 1, left);
              sizes.push(take);
              left -= take;
            }
            list.push({ key: `${cols}`, label: `앞부터 ${label(sizes)}`, spots: rowsShape(sizes, { rowGap: 0.8 }) });
          }
          return list;
        },
      },
      {
        id: "diamond",
        label: "마름모",
        variants: (n) => (n < 4 ? [] : [{ key: "1", label: "", spots: diamondShape(n) }]),
      },
    ],
  },
];

/** 양쪽 끝에 빠진 사람을 세울 때, 프리셋은 이만큼 안쪽에만 놓는다 (m) */
export const SIDE_LANE = 1.2;

/** 칸 단위 모양을 무대 가운데에, 무대에 들어가게 놓는다. padX: 좌우 여백 */
function fitToStage(shape, stage, padX = PRESET_MARGIN) {
  if (shape.length === 0) return [];
  const xs = shape.map((p) => p.x);
  const ys = shape.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const room = { w: Math.max(0.5, stage.width - padX * 2), h: Math.max(0.5, stage.depth - PRESET_MARGIN * 2) };
  const scale = Math.min(PRESET_GAP, maxX > minX ? room.w / (maxX - minX) : PRESET_GAP, maxY > minY ? room.h / (maxY - minY) : PRESET_GAP);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return shape.map((p) =>
    clampToStage(
      {
        x: Math.round((stage.width / 2 + (p.x - cx) * scale) * 100) / 100,
        y: Math.round((stage.depth / 2 + (p.y - cy) * scale) * 100) / 100,
      },
      stage,
    ),
  );
}

/**
 * n 명에게 맞는 프리셋을 카테고리별로: [{ id, label, items: [{ key, presetLabel, label, spots(m) }] }]
 * withSides: 양쪽 끝에 빠진 사람이 서면 프리셋은 그 안쪽에만 놓는다
 */
export function presetCatalog(n, stage, { withSides = false } = {}) {
  const padX = withSides ? Math.min(SIDE_LANE + PRESET_MARGIN, stage.width / 3) : PRESET_MARGIN;
  if (n <= 0) return [];
  return PRESET_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    items: category.presets.flatMap((preset) =>
      preset.variants(n).map((variant) => ({
        key: `${preset.id}:${variant.key}`,
        presetLabel: preset.label,
        label: variant.label,
        spots: fitToStage(variant.spots, stage, padX),
      })),
    ),
  })).filter((category) => category.items.length > 0);
}

/**
 * 프리셋에서 빠진 사람을 무대 양쪽 끝에 세운다.
 * 원래 왼쪽에 있던 사람부터 왼쪽 끝, 나머지는 오른쪽 끝 (각 줄은 원래 앞뒤 순서대로).
 */
export function sidePositions(dancers, stage, reference = {}) {
  if (dancers.length === 0) return {};
  const people = dancers
    .map((d, i) => ({ id: d.id, p: reference[d.id] ?? { x: i, y: 0 } }))
    .sort((a, b) => a.p.x - b.p.x || a.p.y - b.p.y);
  const leftCount = Math.ceil(people.length / 2);
  const edge = Math.min(0.5, stage.width / 6);
  const groups = [
    { list: people.slice(0, leftCount), x: edge },
    { list: people.slice(leftCount), x: stage.width - edge },
  ];
  const result = {};
  for (const { list, x } of groups) {
    const ordered = [...list].sort((a, b) => a.p.y - b.p.y);
    const k = ordered.length;
    const step = k > 1 ? Math.min(1, (stage.depth - 1) / (k - 1)) : 0;
    const top = stage.depth / 2 - (step * (k - 1)) / 2;
    ordered.forEach((person, i) => {
      result[person.id] = clampToStage(
        { x: Math.round(x * 100) / 100, y: Math.round((top + step * i) * 100) / 100 },
        stage,
      );
    });
  }
  return result;
}

/** 센터 자리: 가운데에 가깝고, 같으면 앞쪽 */
function centerSeatIndex(spots, stage) {
  const maxY = Math.max(...spots.map((p) => p.y));
  let best = 0;
  let bestScore = Infinity;
  spots.forEach((p, i) => {
    const score = Math.abs(p.x - stage.width / 2) + (maxY - p.y) * 0.6;
    if (score < bestScore - 1e-6) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * 자리(spots)에 사람을 앉힌다.
 * - centerId 가 있으면 그 사람을 센터 자리(가운데·앞)에
 * - 나머지는 동선이 덜 엉키게, 기준 대형에서 왼쪽에 있던 사람을 왼쪽 자리에 (같으면 뒤→앞)
 */
export function assignSpots(spots, dancers, stage, reference = {}, centerId = null) {
  const seats = [...spots];
  const result = {};
  let people = dancers.map((d, i) => ({ id: d.id, p: reference[d.id] ?? { x: i, y: 0 } }));
  if (centerId && people.some((person) => person.id === centerId) && seats.length > 0) {
    const [seat] = seats.splice(centerSeatIndex(seats, stage), 1);
    result[centerId] = seat;
    people = people.filter((person) => person.id !== centerId);
  }
  const order = (a, b) => a.x - b.x || a.y - b.y;
  people.sort((a, b) => order(a.p, b.p));
  seats.sort(order);
  people.forEach((person, i) => {
    if (seats[i]) result[person.id] = seats[i];
  });
  return result;
}

/** index 뒤에 새 대형(positions)을 넣는다 */
export function insertFormation(doc, index, positions, holdMs) {
  if (doc.formations.length >= MAX_FORMATIONS) return doc;
  const formation = { ...createFormation("", positions) };
  if (holdMs != null) formation.holdMs = holdMs;
  const formations = [...doc.formations];
  formations.splice(index + 1, 0, formation);
  return { ...doc, formations };
}

/* ───────── 간격 (여러 명 골랐을 때) ───────── */

/**
 * 고른 사람들의 간격을 가운데를 기준으로 factor 배 한다.
 * 넓힐 때 무대 밖으로 나가게 되면 가능한 만큼만 넓힌다. 너무 모이면 더 줄이지 않는다.
 */
export function scaleSpacing(doc, index, ids, factor) {
  const formation = doc.formations[index];
  if (!formation) return doc;
  const points = ids.map((id) => [id, formation.positions[id]]).filter(([, p]) => p);
  if (points.length < 2) return doc;
  const c = {
    x: points.reduce((s, [, p]) => s + p.x, 0) / points.length,
    y: points.reduce((s, [, p]) => s + p.y, 0) / points.length,
  };
  const spread = Math.max(...points.map(([, p]) => Math.hypot(p.x - c.x, p.y - c.y)));
  if (factor < 1 && spread * factor < 0.15) return doc;
  let f = factor;
  if (f > 1) {
    f = Math.min(f, maxScaleFactor(doc.stage, points.map(([, p]) => p), c));
    if (f <= 1.001) return doc;
  }
  const moves = Object.fromEntries(
    points.map(([id, p]) => [
      id,
      {
        x: Math.round((c.x + (p.x - c.x) * f) * 100) / 100,
        y: Math.round((c.y + (p.y - c.y) * f) * 100) / 100,
      },
    ]),
  );
  return setPositions(doc, index, moves);
}

/* ───────── 고른 사람들 한꺼번에 바꾸기 (확장 · 회전 · 뒤집기) ───────── */

function selectionPoints(doc, index, ids) {
  const formation = doc.formations[index];
  if (!formation) return null;
  const points = ids.map((id) => [id, formation.positions[id]]).filter(([, p]) => p);
  if (points.length === 0) return null;
  const c = {
    x: points.reduce((sum, [, p]) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, [, p]) => sum + p.y, 0) / points.length,
  };
  return { points, c };
}

/** 가운데 c 기준으로 이만큼까지 벌려도 모두 무대(바닥 포함) 범위 안에 남는 배율 */
function maxScaleFactor(stage, points, c) {
  const b = stageShape(stage).bounds;
  let f = Infinity;
  for (const p of points) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    if (dx > 0) f = Math.min(f, (b.x1 - c.x) / dx);
    if (dx < 0) f = Math.min(f, (b.x0 - c.x) / dx);
    if (dy > 0) f = Math.min(f, (b.y1 - c.y) / dy);
    if (dy < 0) f = Math.min(f, (b.y0 - c.y) / dy);
  }
  return f;
}

function mapSelection(doc, index, ids, fn) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel) return doc;
  const moves = Object.fromEntries(sel.points.map(([id, p]) => [id, fn(p, sel.c)]));
  return setPositions(doc, index, moves);
}

/**
 * 프리셋 간격 조절: 자리들을 가운데 기준으로 factor 배 (1 = 그대로).
 * 넓힐 때는 무대 범위 안에 남는 만큼만, 자리는 무대 모양 안으로.
 */
export function spreadSpots(spots, factor, stage) {
  if (spots.length < 2 || factor === 1) return spots;
  const c = {
    x: spots.reduce((sum, p) => sum + p.x, 0) / spots.length,
    y: spots.reduce((sum, p) => sum + p.y, 0) / spots.length,
  };
  const f = Math.max(0.05, factor > 1 ? Math.min(factor, maxScaleFactor(stage, spots, c)) : factor);
  return spots.map((p) => clampToStage({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f }, stage));
}

/** 확장 슬라이더: 가운데 기준 배율 (1 = 그대로). 무대 밖으로 나가기 전까지만 벌어진다 */
export function scaleSelection(doc, index, ids, factor) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel || sel.points.length < 2) return doc;
  const f = Math.max(0.05, Math.min(factor, maxScaleFactor(doc.stage, sel.points.map(([, p]) => p), sel.c)));
  return mapSelection(doc, index, ids, (p, c) => ({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f }));
}

/* 간격: 같은 줄 옆 사람과의 가로 거리(가운데끼리, m). 발을 어깨 너비로 벌리고 선 사람 기준
 *  (발 가운데 ±0.2m, 발 너비 0.1m)
 *  발안발: 옆 사람 발이 내 발 안쪽까지 · 발발: 발끼리 닿게 · 발옆발: 발 하나 띄워서 · 발옆옆발: 발 둘 띄워서 */
export const SPACING_PRESETS = [
  { label: "발안발", value: 0.4 },
  { label: "발발", value: 0.5 },
  { label: "발옆발", value: 0.6 },
  { label: "발옆옆발", value: 0.7 },
];

/** 앞뒤 위치가 이만큼 안쪽이면 같은 줄 */
const ROW_TOLERANCE = 0.3;
/** 좌우 위치가 이만큼 안쪽이면 같은 칸 (앞뒤로 겹쳐 선 사람) */
const COLUMN_TOLERANCE = 0.15;

/** 모두가 두 명 이상인 가로줄에 서 있는지 (발옆발 같은 이름은 이때만 뜻이 있다) */
function inRows(points) {
  if (points.length < 2) return false;
  const ys = points.map((p) => p.y).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i <= ys.length; i += 1) {
    if (i < ys.length && ys[i] - ys[i - 1] < ROW_TOLERANCE) run += 1;
    else {
      if (run < 2) return false;
      run = 1;
    }
  }
  return true;
}

/**
 * 좌우 칸: 관객 쪽에서 본 가로 위치. 좌우 위치가 거의 같은 사람(앞뒤로 겹친 사람)은 한 칸.
 * 엇갈린 두 줄이면 앞 · 뒤 사람이 번갈아 한 칸씩. [{ x, items }] 왼쪽부터
 */
function columnsOf(list) {
  const items = [...list].sort((a, b) => a.p.x - b.p.x);
  const cols = [];
  for (const it of items) {
    const last = cols[cols.length - 1];
    if (last && it.p.x - last.items[last.items.length - 1].p.x < COLUMN_TOLERANCE) last.items.push(it);
    else cols.push({ items: [it] });
  }
  for (const c of cols) c.x = c.items.reduce((sum, it) => sum + it.p.x, 0) / c.items.length;
  return cols;
}

/** 옆 칸끼리 가로 간격 목록 (m). 칸이 하나뿐이면 null */
function columnGaps(list) {
  const cols = columnsOf(list);
  return cols.length < 2 ? null : cols.slice(1).map((c, i) => c.x - cols[i].x);
}

const selectionItems = (doc, index, ids) => {
  const sel = selectionPoints(doc, index, ids);
  return sel ? sel.points.map(([id, p]) => ({ id, p })) : null;
};
const spotItems = (spots) => spots.map((p, i) => ({ id: i, p }));
const meanGap = (gaps) => {
  if (!gaps) return null;
  const mean = gaps.reduce((a, d) => a + d, 0) / gaps.length;
  return mean < 0.01 ? null : mean;
};
const lineupOf = (list) => {
  if (!list || !inRows(list.map((it) => it.p))) return null;
  const gaps = columnGaps(list);
  if (!gaps) return null;
  return Math.max(...gaps) <= Math.min(...gaps) * 1.25 ? "even" : "uneven";
};

/** 고른 사람들의 지금 간격: 관객 쪽에서 본 옆 칸끼리 가로 거리 평균 (m). 한 명 이하면 null */
export function selectionSpacing(doc, index, ids) {
  const list = selectionItems(doc, index, ids);
  return list ? meanGap(columnGaps(list)) : null;
}

/**
 * 가로줄로 섰는지: "even" 모두 가로줄에 같은 간격 · "uneven" 가로줄인데 간격이 다름 · null 가로줄이 아님(사선 · 원 등)
 */
export function selectionLineup(doc, index, ids) {
  return lineupOf(selectionItems(doc, index, ids));
}

/** 프리셋 자리(spots)의 가로 간격 평균 (m). 없으면 null */
export function spotsSpacing(spots) {
  return meanGap(columnGaps(spotItems(spots)));
}

/** 프리셋 자리가 가로줄로 같은 간격인지 */
export function spotsSpacingEven(spots) {
  return lineupOf(spotItems(spots)) === "even";
}

/** 프리셋 자리의 가로 간격을 target(m)으로: 가운데 기준 좌우로만 */
export function spaceSpots(spots, target, stage) {
  const now = spotsSpacing(spots);
  if (!now) return spots;
  const f = target / now;
  const cx = spots.reduce((s, p) => s + p.x, 0) / spots.length;
  return spots.map((p) => clampToStage({ x: cx + (p.x - cx) * f, y: p.y }, stage));
}

/** 가로 간격을 target(m)으로: 좌우로만 늘이거나 줄인다 (앞뒤 위치 그대로). 기준 사람(없으면 가운데)은 제자리 */
export function setSpacing(doc, index, ids, target, anchorId = null) {
  const now = selectionSpacing(doc, index, ids);
  const sel = selectionPoints(doc, index, ids);
  if (!now || !sel) return doc;
  const f = target / now;
  const ax = sel.points.find(([id]) => id === anchorId)?.[1].x ?? sel.c.x;
  const moves = {};
  for (const [id, p] of sel.points) moves[id] = { x: ax + (p.x - ax) * f, y: p.y };
  return setPositions(doc, index, moves);
}

/** 간격 기준으로 쓸 기본 사람: 고른 사람들 가운데에 가장 가까운 사람 */
export function defaultSpacingAnchor(doc, index, ids) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel) return ids[0] ?? null;
  let best = null;
  for (const [id, p] of sel.points) {
    const d = Math.hypot(p.x - sel.c.x, p.y - sel.c.y);
    if (!best || d < best.d) best = { id, d };
  }
  return best?.id ?? null;
}

/**
 * 간격 고르게 (가로): 관객 쪽에서 본 칸 순서는 그대로, 옆 칸끼리 가로 간격을 모두 같게 (지금 평균 간격).
 * 엇갈린 줄이면 앞 · 뒤 사람이 번갈아 같은 간격. 기준 사람은 제자리(없으면 가운데), 앞뒤 위치는 그대로
 */
export function evenSpacing(doc, index, ids, anchorId) {
  const list = selectionItems(doc, index, ids);
  const gap = list ? meanGap(columnGaps(list)) : null;
  if (!gap) return doc;
  const cols = columnsOf(list);
  const a = cols.findIndex((c) => c.items.some((it) => it.id === anchorId));
  const anchor = a >= 0 ? cols[a].items.find((it) => it.id === anchorId) : null;
  const start = anchor
    ? anchor.p.x - a * gap
    : cols.reduce((sum, c) => sum + c.x, 0) / cols.length - ((cols.length - 1) * gap) / 2;
  const moves = {};
  cols.forEach((c, k) => {
    for (const it of c.items) moves[it.id] = { x: start + k * gap, y: it.p.y };
  });
  return setPositions(doc, index, moves);
}

/**
 * 회전: 대형(자리)은 그대로 두고 댄서가 자리를 따라 돈다.
 * 자리는 가운데를 기준으로 시계 방향 순서. steps = 1 이면 모두 시계 방향 다음 사람 자리로,
 * 1.5 처럼 사이 값이면 두 자리 사이 선 위 (슬라이더 끄는 중).
 */
export function rotateSelection(doc, index, ids, steps) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel || sel.points.length < 2) return doc;
  const { c } = sel;
  // 화면 y 가 아래로 커지므로 atan2 가 커지는 쪽이 시계 방향 (관객 방향 뒤집기는 180° 회전이라 방향 그대로)
  const ring = [...sel.points].sort(
    ([idA, a], [idB, b]) =>
      Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x) || (idA < idB ? -1 : 1),
  );
  const n = ring.length;
  const spot = (k) => ring[((k % n) + n) % n][1];
  const moves = {};
  ring.forEach(([id], i) => {
    const t = i + steps;
    const k = Math.floor(t);
    const frac = t - k;
    const a = spot(k);
    const b = spot(k + 1);
    moves[id] = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
  });
  return setPositions(doc, index, moves);
}

/** 고른 두 사람 자리 맞바꾸기 (둘을 180° 돌린 것과 같다) */
export function swapSelection(doc, index, ids) {
  if (ids.length !== 2) return doc;
  const positions = doc.formations[index]?.positions ?? {};
  const [a, b] = ids;
  if (!positions[a] || !positions[b]) return doc;
  return setPositions(doc, index, { [a]: { ...positions[b] }, [b]: { ...positions[a] } });
}

/** 템플릿 자리들을 center 로 옮긴다 (고른 사람들 자리 가운데에 놓을 때). 무대 밖은 안으로 */
export function centerSpotsOn(spots, center, stage) {
  if (spots.length === 0 || !center) return spots;
  const c = {
    x: spots.reduce((sum, p) => sum + p.x, 0) / spots.length,
    y: spots.reduce((sum, p) => sum + p.y, 0) / spots.length,
  };
  return spots.map((p) => clampToStage({ x: p.x + center.x - c.x, y: p.y + center.y - c.y }, stage));
}

/**
 * 정렬: row = 가로 한 줄(앞뒤를 평균에), column = 세로 한 줄(좌우를 평균에),
 * spreadX / spreadY = 양 끝은 그대로 두고 가로 / 세로 간격을 똑같이
 */
export function alignSelection(doc, index, ids, mode) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel || sel.points.length < 2) return doc;
  const { points, c } = sel;
  if (mode === "row" || mode === "column") {
    const moves = Object.fromEntries(
      points.map(([id, p]) => [id, mode === "row" ? { x: p.x, y: round2(c.y) } : { x: round2(c.x), y: p.y }]),
    );
    return setPositions(doc, index, moves);
  }
  const axis = mode === "spreadX" ? "x" : "y";
  const other = axis === "x" ? "y" : "x";
  const sorted = [...points].sort((a, b) => a[1][axis] - b[1][axis] || a[1][other] - b[1][other]);
  const lo = sorted[0][1][axis];
  const step = (sorted[sorted.length - 1][1][axis] - lo) / (sorted.length - 1);
  const moves = Object.fromEntries(sorted.map(([id, p], i) => [id, { ...p, [axis]: round2(lo + step * i) }]));
  return setPositions(doc, index, moves);
}

/** 뒤집기: horizontal = 좌우, 아니면 앞뒤 */
export function flipSelection(doc, index, ids, horizontal) {
  return mapSelection(doc, index, ids, (p, c) =>
    horizontal ? { x: 2 * c.x - p.x, y: p.y } : { x: p.x, y: 2 * c.y - p.y },
  );
}

/**
 * 센터 시간: 대형마다 '센터' 한 명을 정해 그 대형이 머무는 시간을 더한다.
 * 센터 = 무대 가운데 세로선에 가장 가까운 사람들(0.5m 안) 중 가장 앞(관객 쪽)
 * @returns {{ byId: Record<string, number>, totalMs: number }}
 */
export function autoCenterId(doc, formation) {
  const mid = doc.stage.width / 2;
  const pts = doc.dancers.map((d) => [d.id, formation.positions[d.id]]).filter(([, p]) => p);
  if (pts.length === 0) return null;
  const nearest = Math.min(...pts.map(([, p]) => Math.abs(p.x - mid)));
  return pts
    .filter(([, p]) => Math.abs(p.x - mid) <= nearest + 0.5)
    .sort((a, b) => b[1].y - a[1].y || Math.abs(a[1].x - mid) - Math.abs(b[1].x - mid))[0][0];
}

/** 그 대형의 센터: 직접 정한 사람(아직 인원에 있으면) → 아니면 자동 */
export function centerIdOf(doc, formation) {
  const set = formation.centerId;
  if (set && doc.dancers.some((d) => d.id === set)) return set;
  return autoCenterId(doc, formation);
}

/** 대형 index 의 센터를 직접 정한다 (null = 자동) */
export function setFormationCenter(doc, index, dancerId) {
  return {
    ...doc,
    formations: doc.formations.map((f, i) => (i === index ? { ...f, centerId: dancerId || null } : f)),
  };
}

export function centerStats(doc) {
  const times = formationTimes(doc);
  const byId = {};
  let totalMs = 0;
  const perFormation = doc.formations.map((formation, i) => {
    const ms = times[i] ? times[i].end - times[i].start : 0;
    totalMs += ms;
    const id = centerIdOf(doc, formation);
    if (id && ms > 0) byId[id] = (byId[id] ?? 0) + ms;
    return { id, ms, manual: Boolean(formation.centerId && id === formation.centerId), autoId: autoCenterId(doc, formation) };
  });
  return { byId, totalMs, perFormation };
}
