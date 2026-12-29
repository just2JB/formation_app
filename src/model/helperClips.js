/**
 * 사용법 영상: 헷갈리기 쉬운 동작을 손가락과 함께 그려서 보인다. 파일이 아니라 그림이라 작고 또렷하고, 말을 바꾸면 글도 바뀐다.
 * 겹(ClipLayer)마다 그때의 모양을 정하고, 그리는 쪽이 프레임마다 부른다. 끝과 처음의 모양이 같아서 이어서 되풀이된다.
 * 그림 칸은 가로 160, 세로 100 이다.
 *
 * @typedef {import("./i18n.js").Words} Words
 * @typedef {"pose" | "select" | "curve" | "card" | "loop"} ClipId
 * @typedef {"floor" | "edge" | "faint" | "soft" | "white" | "one" | "two" | "three" | "four" | "deep" | "blue" | "ink"} ClipTone
 * @typedef {{ d: string | ((ms: number) => string), fill?: ClipTone, stroke?: ClipTone, width?: number, dash?: string }} ClipLayer
 * @typedef {{ at: number, still: number, text: Words }} ClipStep at: 시작하는 때 · still: 멈춰 두고 보일 때 (ms)
 * @typedef {{ text: Words, x: number, y: number, w: number }} ClipWord x · y: 가운데
 * @typedef {{ title: Words, ms: number, steps: ClipStep[], layers: ClipLayer[], words?: ClipWord[] }} Clip
 */
import { handShape } from "./hand.js";
import { k } from "./i18n.js";

export const CLIP_W = 160;
export const CLIP_H = 100;
const NONE = "M0 0";

/** @param {number} a @param {number} b @param {number} p */
function mix(a, b, p) {
  "worklet";
  return a + (b - a) * p;
}
/** from ~ to 사이에서 0 → 1 로 부드럽게 @param {number} ms @param {number} from @param {number} to */
function part(ms, from, to) {
  "worklet";
  const p = Math.min(1, Math.max(0, (ms - from) / (to - from)));
  return p * p * (3 - 2 * p);
}
/** @param {number} v */
function n(v) {
  "worklet";
  return Math.round(v * 100) / 100;
}
/** @param {number} x @param {number} y @param {number} r */
function dot(x, y, r) {
  "worklet";
  if (r < 0.05) return NONE;
  return `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;
}
/** @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
function box(x, y, w, h, r) {
  "worklet";
  if (w < 0.05 || h < 0.05) return NONE;
  const c = Math.min(r, w / 2, h / 2);
  const side = w - 2 * c;
  const tall = h - 2 * c;
  return `M${n(x + c)} ${n(y)}h${n(side)}a${n(c)} ${n(c)} 0 0 1 ${n(c)} ${n(c)}v${n(tall)}a${n(c)} ${n(c)} 0 0 1 ${n(-c)} ${n(c)}h${n(-side)}a${n(c)} ${n(c)} 0 0 1 ${n(-c)} ${n(-c)}v${n(-tall)}a${n(c)} ${n(c)} 0 0 1 ${n(c)} ${n(-c)}Z`;
}

/* ───────── 손 ───────── */

/** 연습에서 무대 위에 그리는 손(model/hand.js)과 같은 모양 */
const { x: HAND_X, y: HAND_Y, rest: HAND } = handShape(0.52);
/**
 * 손가락이 지나는 곳 [때, x, y, 누르고 있으면 1]. 처음 것보다 앞이거나 마지막 것보다 뒤면 화면에 없다
 * @param {number} ms @param {number[][]} way @returns {number[] | null} [x, y, 눌린 정도]
 */
function fingerAt(ms, way) {
  "worklet";
  const last = way.length - 1;
  if (ms <= way[0][0] || ms >= way[last][0]) return null;
  let i = 0;
  while (i < last - 1 && ms >= way[i + 1][0]) i += 1;
  const a = way[i];
  const b = way[i + 1];
  const p = part(ms, a[0], b[0]);
  // 누르고 떼는 것은 움직이는 것보다 빠르다
  const down = mix(a[3], b[3], part(ms, b[0] - 140, b[0]));
  return [mix(a[1], b[1], p), mix(a[2], b[2], p), down];
}
/** 누르면 손끝이 닿고 둥근 표시가 나온다. 누르지 않은 손은 조금 떨어져 있다 @param {number[][]} way @returns {ClipLayer[]} */
const finger = (way) => [
  {
    stroke: "white",
    width: 0.9,
    d: (ms) => {
      "worklet";
      const at = fingerAt(ms, way);
      return at && at[2] > 0.02 ? dot(at[0], at[1], 4 + at[2] * 3.5) : NONE;
    },
  },
  {
    fill: "white",
    stroke: "ink",
    width: 0.8,
    d: (ms) => {
      "worklet";
      const at = fingerAt(ms, way);
      if (!at) return NONE;
      const away = 1 - at[2];
      return `M${n(at[0] + HAND_X + away * 1.6)} ${n(at[1] + HAND_Y + away * 3)}${HAND}`;
    },
  },
];

/* ───────── 3D 설정: 사람을 누르고, 원을 돌리고, 몸 높이를 고른다 ───────── */

const MAN = { x: 80, y: 62, size: 34, tilt: 0.469, up: 0.883, ring: 0.72 };
const POSE = { tap: 800, turn: [1700, 3100], sit: 4300, lie: 5900, back: 7300, ms: 8200 };
const LEVEL = { x: 20, y: 85, w: 28.5, h: 12, gap: 2 };

/** 돌린 각도. 45° 마다 딱딱 맞는다 @param {number} ms */
function facingAt(ms) {
  "worklet";
  const { turn, back, ms: end } = POSE;
  const len = turn[1] - turn[0];
  const near = 45 * part(ms, turn[0] + len * 0.35, turn[0] + len * 0.45) + 45 * part(ms, turn[0] + len * 0.75, turn[0] + len * 0.85);
  return near * (1 - part(ms, back, end - 200));
}
/** 0 서기 · 2 앉기 · 3 눕기 @param {number} ms */
function levelAt(ms) {
  "worklet";
  const { sit, lie, back, ms: end } = POSE;
  return (2 * part(ms, sit, sit + 450) + part(ms, lie, lie + 500)) * (1 - part(ms, back, end - 200));
}
/**
 * 몸을 그릴 점들. 진짜 3D 무대와 같은 몸(허벅지 · 정강이 0.45m)과 자세(model/stage3d.js poseFor)를 비스듬히 내려다본다
 * @param {number} ms @returns {number[][]} [목, 골반, 머리, 왼 · 오른쪽마다 어깨 팔꿈치 손 골반 무릎 발]
 */
function bodyAt(ms) {
  "worklet";
  const level = levelAt(ms);
  const lie = Math.max(0, level - 2);
  const bend = level <= 1 ? level * 35 : level <= 2 ? 35 + (level - 1) * 40 : 75 * (1 - lie);
  const lean = level <= 1 ? level * 45 : level <= 2 ? 45 - (level - 1) * 20 : 25 * (1 - lie);
  const deg = Math.PI / 180;
  const kc = Math.cos(bend * deg) * 0.45;
  const ks = Math.sin(bend * deg) * 0.45;
  const lc = Math.cos(lean * deg);
  const ls = Math.sin(lean * deg);
  const hip = level <= 2 ? 2 * kc + 0.06 : mix(0.9 * Math.cos(75 * deg) + 0.06, 0.14, lie);
  const fc = Math.cos(lie * 90 * deg);
  const fs = Math.sin(lie * 90 * deg);
  const yaw = facingAt(ms) * deg;
  const yc = Math.cos(yaw);
  const ys = Math.sin(yaw);
  // 골반에서 잰 자리(옆, 위, 앞)를 그림의 자리로
  const at = (x, up, front) => {
    const y = hip + up * fc + front * fs;
    const z = front * fc - up * fs;
    return [MAN.x + (x * yc + z * ys) * MAN.size, MAN.y - y * MAN.size * MAN.up + (z * yc - x * ys) * MAN.size * MAN.tilt];
  };
  const out = [at(0, 0.55 * lc, 0.55 * ls), at(0, 0.02, 0), at(0, 0.8 * lc, 0.8 * ls)];
  for (let side = -1; side <= 1; side += 2) {
    const up = 0.52 * lc;
    const front = 0.52 * ls;
    out.push(at(side * 0.21, up, front), at(side * 0.25, up - 0.29, front), at(side * 0.24, up - 0.54, front + 0.06));
    out.push(at(side * 0.1, 0, 0), at(side * 0.1, -kc, ks), at(side * 0.1, -2 * kc, 0));
  }
  return out;
}
/** @param {number[][]} points */
function through(points) {
  "worklet";
  return points.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("");
}
/** 원이 나타난 정도 @param {number} ms */
function ringAt(ms) {
  "worklet";
  return part(ms, POSE.tap, POSE.tap + 300) * (1 - part(ms, POSE.back + 300, POSE.ms - 100));
}
/** 원 위의 자리. 손잡이는 손가락을 그대로 따라간다 @param {number} deg */
function rimOf(deg) {
  "worklet";
  const a = (deg * Math.PI) / 180;
  const r = MAN.ring * MAN.size;
  return [MAN.x + Math.sin(a) * r, MAN.y + Math.cos(a) * r * MAN.tilt];
}
/** 고른 몸 높이의 칸 @param {number} ms */
function pickedAt(ms) {
  "worklet";
  const { sit, lie, back } = POSE;
  return ms < sit || ms > back ? 0 : ms < lie ? 2 : 3;
}
/** @param {number} i */
const levelX = (i) => LEVEL.x + i * (LEVEL.w + LEVEL.gap);

/** @type {Clip} */
const pose = {
  title: k("방향과 몸 높이 정하기"),
  ms: POSE.ms,
  steps: [
    { at: 0, still: 1200, text: k("사람 누르기") },
    { at: 1400, still: 2900, text: k("원을 돌려 방향 바꾸기") },
    { at: 3400, still: 5400, text: k("서기 · 숙이기 · 앉기 · 눕기 고르기") },
  ],
  words: [k("서기"), k("숙이기"), k("앉기"), k("눕기")].map((text, i) => ({ text, x: levelX(i) + LEVEL.w / 2, y: LEVEL.y + LEVEL.h / 2, w: LEVEL.w })),
  layers: [
    { d: box(8, 34, 144, 46, 6), fill: "floor", stroke: "edge", width: 0.6 },
    {
      stroke: "white",
      width: 1.2,
      d: (ms) => {
        "worklet";
        const r = MAN.ring * MAN.size * ringAt(ms);
        const h = r * MAN.tilt;
        return r < 0.1 ? NONE : `M${n(MAN.x - r)} ${MAN.y}a${n(r)} ${n(h)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(h)} 0 1 0 ${n(-r * 2)} 0Z`;
      },
    },
    {
      fill: "soft",
      d: (ms) => {
        "worklet";
        const on = ringAt(ms);
        let d = NONE;
        for (let i = 0; i < 8 && on > 0.9; i += 1) {
          const [x, y] = rimOf(i * 45);
          d += dot(x, y, 1.2);
        }
        return d;
      },
    },
    {
      stroke: "deep",
      width: 4.4,
      d: (ms) => {
        "worklet";
        const p = bodyAt(ms);
        return through(p.slice(3, 6)) + through(p.slice(6, 9)) + through(p.slice(9, 12)) + through(p.slice(12, 15));
      },
    },
    {
      stroke: "one",
      width: 10,
      d: (ms) => {
        "worklet";
        return through(bodyAt(ms).slice(0, 2));
      },
    },
    {
      fill: "one",
      d: (ms) => {
        "worklet";
        const [x, y] = bodyAt(ms)[2];
        return dot(x, y, 4.8);
      },
    },
    {
      fill: "white",
      d: (ms) => {
        "worklet";
        const [x, y] = rimOf(90 * part(ms, POSE.turn[0], POSE.turn[1]) * (1 - part(ms, POSE.back, POSE.ms - 200)));
        return dot(x, y, 3 * ringAt(ms));
      },
    },
    { d: [0, 1, 2, 3].map((i) => box(levelX(i), LEVEL.y, LEVEL.w, LEVEL.h, 4)).join(""), stroke: "edge", width: 0.6 },
    {
      fill: "faint",
      stroke: "white",
      width: 1,
      d: (ms) => {
        "worklet";
        return box(LEVEL.x + pickedAt(ms) * (LEVEL.w + LEVEL.gap), LEVEL.y, LEVEL.w, LEVEL.h, 4);
      },
    },
    ...finger([
      [150, 118, 30, 0],
      [650, 82, 40, 0],
      [800, 82, 40, 1],
      [950, 82, 40, 0],
      [1500, 80, 73.5, 0],
      [1650, 80, 73.5, 1],
      [2350, 97.3, 70.1, 1],
      [3100, 104.5, 62, 1],
      [3300, 104.5, 62, 0],
      [4100, 95.2, 88.5, 0],
      [4300, 95.2, 88.5, 1],
      [4500, 95.2, 88.5, 0],
      [5700, 125.7, 88.5, 0],
      [5900, 125.7, 88.5, 1],
      [6100, 125.7, 88.5, 0],
      [6700, 140, 76, 0],
    ]),
  ],
};

/* ───────── 여러 명 고르기: 빈 곳을 꾹 누른 채 끌어 감싸고, 한 명을 끌어 함께 옮긴다 ───────── */

const PICK = { x: 36, y: 16, armed: 1100, from: 1300, to: 2700, w: 66, h: 50, held: 3600, move: [3700, 5100], clear: 6500, ms: 7400 };
/** 세 명은 상자에 들어가고 한 명은 남는다 */
const GROUP = [
  [58, 32],
  [84, 32],
  [71, 51],
];
const REST = [124, 74];
const STEP = [22, 18];

/** @param {number} ms */
function shiftAt(ms) {
  "worklet";
  return part(ms, PICK.move[0], PICK.move[1]) * (1 - part(ms, PICK.clear + 200, PICK.ms - 100));
}
/** @param {number} i @returns {(ms: number) => string} */
const member = (i) => (ms) => {
  "worklet";
  const p = shiftAt(ms);
  return dot(GROUP[i][0] + STEP[0] * p, GROUP[i][1] + STEP[1] * p, 6);
};

/** @type {Clip} */
const select = {
  title: k("여러 명 고르기"),
  ms: PICK.ms,
  steps: [
    { at: 0, still: 1200, text: k("빈 곳을 꾹 누르기") },
    { at: 1300, still: 2600, text: k("그대로 끌어 사람들 감싸기") },
    { at: 3000, still: 5000, text: k("고른 한 명을 끌어 모두 옮기기") },
  ],
  layers: [
    { d: box(12, 6, 136, 88, 6), fill: "floor", stroke: "edge", width: 0.6 },
    { d: "M80 6V94M12 50H148", stroke: "faint", width: 0.6 },
    { d: dot(REST[0], REST[1], 6), fill: "four" },
    { d: member(0), fill: "one" },
    { d: member(1), fill: "two" },
    { d: member(2), fill: "three" },
    {
      stroke: "white",
      width: 1.2,
      d: (ms) => {
        "worklet";
        if (ms > PICK.clear) return NONE;
        const p = part(ms, PICK.from, PICK.to);
        const by = shiftAt(ms);
        let d = NONE;
        for (const [x, y] of GROUP) if (x < PICK.x + PICK.w * p && y < PICK.y + PICK.h * p) d += dot(x + STEP[0] * by, y + STEP[1] * by, 8.2);
        return d;
      },
    },
    {
      fill: "faint",
      stroke: "white",
      width: 0.9,
      d: (ms) => {
        "worklet";
        if (ms > PICK.to + 200) return NONE;
        const p = part(ms, PICK.from, PICK.to);
        // 꾹 누르는 동안 준비 표시가 커진다
        if (p <= 0) return dot(PICK.x, PICK.y, 9 * part(ms, 700, PICK.armed));
        return box(PICK.x, PICK.y, PICK.w * p, PICK.h * p, 1);
      },
    },
    ...finger([
      [150, 60, 14, 0],
      [450, PICK.x, PICK.y, 0],
      [600, PICK.x, PICK.y, 1],
      [PICK.from, PICK.x, PICK.y, 1],
      [PICK.to, PICK.x + PICK.w, PICK.y + PICK.h, 1],
      [2900, PICK.x + PICK.w, PICK.y + PICK.h, 0],
      [3400, 71, 51, 0],
      [PICK.held, 71, 51, 1],
      [PICK.move[0], 71, 51, 1],
      [PICK.move[1], 71 + STEP[0], 51 + STEP[1], 1],
      [5300, 71 + STEP[0], 51 + STEP[1], 0],
      [5900, 112, 84, 0],
    ]),
  ],
};

/* ───────── 동선 휘기: 가운데의 점을 끌어 막고 선 사람을 돌아간다 ───────── */

const WAY = { a: 32, b: 128, y: 66, top: 28, grab: 1100, bent: 2700, go: [3500, 5600], clear: 6700, ms: 7600 };

/** 가운데 점의 높이 @param {number} ms */
function knobAt(ms) {
  "worklet";
  return mix(WAY.y, WAY.top, part(ms, WAY.grab, WAY.bent) * (1 - part(ms, WAY.clear + 200, WAY.ms - 100)));
}
/** 가운데 점을 지나는 굽은 길에서 p 만큼 간 곳 @param {number} p @param {number} knob */
function bendAt(p, knob) {
  "worklet";
  const turn = 2 * knob - WAY.y;
  const q = 1 - p;
  return [mix(WAY.a, WAY.b, p), q * q * WAY.y + 2 * q * p * turn + p * p * WAY.y];
}

/** @type {Clip} */
const curve = {
  title: k("동선 휘기"),
  ms: WAY.ms,
  steps: [
    { at: 0, still: 900, text: k("다음 대형 켜고 가운데 점 잡기") },
    { at: 1100, still: 2700, text: k("끌어서 길 휘기") },
    { at: 3300, still: 4500, text: k("굽은 길로 이동") },
  ],
  layers: [
    { d: box(12, 6, 136, 88, 6), fill: "floor", stroke: "edge", width: 0.6 },
    { d: dot(WAY.b, WAY.y, 6), stroke: "one", width: 1, dash: "2 2" },
    { d: dot(80, WAY.y, 6), fill: "three" },
    {
      stroke: "white",
      width: 1.2,
      dash: "3 2.4",
      d: (ms) => {
        "worklet";
        return `M${WAY.a} ${WAY.y}Q80 ${n(2 * knobAt(ms) - WAY.y)} ${WAY.b} ${WAY.y}`;
      },
    },
    {
      fill: "one",
      d: (ms) => {
        "worklet";
        const [x, y] = bendAt(part(ms, WAY.go[0], WAY.go[1]), knobAt(Math.min(ms, WAY.clear)));
        // 다시 시작할 때는 작아졌다가 처음 자리에서 커진다
        if (ms > WAY.clear + 200) return dot(WAY.a, WAY.y, 6 * part(ms, WAY.clear + 250, WAY.clear + 500));
        return dot(x, y, 6 * (1 - part(ms, WAY.clear, WAY.clear + 200)));
      },
    },
    {
      fill: "white",
      d: (ms) => {
        "worklet";
        return dot(80, knobAt(ms), 2.8);
      },
    },
    ...finger([
      [150, 108, 84, 0],
      [800, 80, WAY.y, 0],
      [1000, 80, WAY.y, 1],
      [WAY.grab, 80, WAY.y, 1],
      [WAY.bent, 80, WAY.top, 1],
      [2900, 80, WAY.top, 0],
      [3400, 106, 18, 0],
    ]),
  ],
};

/* ───────── 대형 카드: 오른쪽 끝을 끌어 길이, 꾹 눌러 끌어 순서, 꾹 눌렀다 떼어 메뉴 ───────── */

const CARD = { x: 16, y: 36, w: 36, h: 38, gap: 3, more: 18, long: [800, 2000], lift: 3500, move: [3700, 5000], drop: 5200, hold: 6300, menu: 7100, close: 8400, ms: 9200 };
/** 카드 안의 작은 무대에 선 사람들 (카드 왼쪽 위에서) */
const FORMS = [
  [10, 12, 18, 12, 26, 12],
  [10, 10, 18, 18, 26, 10],
  [18, 8, 11, 17, 25, 17],
];

/** 카드 셋의 [x, y, 폭]. 두 번째가 길어지고, 첫 번째가 그 뒤로 간다 @param {number} ms */
function cardsAt(ms) {
  "worklet";
  const { x, y, w, gap, more, long, lift, move, drop, close, ms: end } = CARD;
  const undo = 1 - part(ms, close + 100, end - 100);
  const wide = w + more * part(ms, long[0], long[1]) * undo;
  const passed = part(ms, mix(move[0], move[1], 0.55), mix(move[0], move[1], 0.8)) * undo;
  const placed = part(ms, drop, drop + 200);
  // 끌려 다니는 거리: 놓으면 제 칸으로 딱 붙는다
  const slot = (wide + gap) * undo;
  const dragged = mix((w + more + gap + 5) * part(ms, move[0], move[1]), slot, placed);
  const up = 4 * part(ms, lift - 60, lift + 60) * (1 - placed);
  return [
    [x + dragged, y - up, w],
    [x + (w + gap) * (1 - passed), y, wide],
    [x + w + gap + wide + gap, y, w],
  ];
}
/** @param {number} i @returns {(ms: number) => string} */
const card = (i) => (ms) => {
  "worklet";
  const [x, y, w] = cardsAt(ms)[i];
  return box(x, y, w, CARD.h, 4);
};
/** @param {number} i @returns {(ms: number) => string} */
const people = (i) => (ms) => {
  "worklet";
  const [x, y, w] = cardsAt(ms)[i];
  const at = x + (w - CARD.w) / 2;
  const f = FORMS[i];
  return dot(at + f[0], y + f[1], 2.6) + dot(at + f[2], y + f[3], 2.6) + dot(at + f[4], y + f[5], 2.6);
};
/** 오른쪽 끝의 손잡이 @param {number} i @returns {(ms: number) => string} */
const grip = (i) => (ms) => {
  "worklet";
  const [x, y, w] = cardsAt(ms)[i];
  return box(x + w - 4.2, y + 13, 1.6, 12, 0.8);
};
/** 메뉴가 펼쳐진 정도 @param {number} ms */
function menuAt(ms) {
  "worklet";
  return part(ms, CARD.menu, CARD.menu + 160) * (1 - part(ms, CARD.close - 160, CARD.close));
}

/** @type {Clip} */
const cardClip = {
  title: k("대형 카드 다루기"),
  ms: CARD.ms,
  steps: [
    { at: 0, still: 2000, text: k("오른쪽 끝을 끌어 길이 조절") },
    { at: 2500, still: 4600, text: k("꾹 누른 채 끌어 순서 바꾸기") },
    { at: 5700, still: 7800, text: k("꾹 눌렀다 떼어 메뉴 열기") },
  ],
  layers: [
    { d: "M8 80H152", stroke: "edge", width: 0.8 },
    { d: "M16 80v3M36 80v3M56 80v3M76 80v3M96 80v3M116 80v3M136 80v3", stroke: "edge", width: 0.8 },
    ...[2, 1, 0].flatMap((i) => [
      { d: card(i), fill: /** @type {const} */ ("floor"), stroke: /** @type {const} */ ("edge"), width: 0.8 },
      { d: people(i), fill: /** @type {ClipTone} */ (["one", "two", "three"][i]) },
      { d: grip(i), fill: /** @type {const} */ ("soft") },
    ]),
    {
      stroke: "white",
      width: 1.2,
      d: (ms) => {
        "worklet";
        const { long, lift, drop } = CARD;
        const i = ms > long[0] - 100 && ms < long[1] + 200 ? 1 : ms > lift && ms < drop + 200 ? 0 : -1;
        if (i < 0) return NONE;
        const [x, y, w] = cardsAt(ms)[i];
        return box(x, y, w, CARD.h, 4);
      },
    },
    {
      fill: "soft",
      d: (ms) => {
        "worklet";
        return box(40, 6, 56 * menuAt(ms), 30, 4);
      },
    },
    {
      stroke: "white",
      width: 2,
      d: (ms) => {
        "worklet";
        return menuAt(ms) > 0.95 ? "M47 13H82M47 21H74M47 29H78" : NONE;
      },
    },
    ...finger([
      [150, 112, 88, 0],
      [600, 88, 55, 0],
      [750, 88, 55, 1],
      [CARD.long[0], 88, 55, 1],
      [CARD.long[1], 88 + CARD.more, 55, 1],
      [2200, 88 + CARD.more, 55, 0],
      [2800, 34, 60, 0],
      [2950, 34, 60, 1],
      [CARD.move[0], 34, 60, 1],
      [CARD.move[1], 34 + CARD.w + CARD.more + CARD.gap + 5, 60, 1],
      [CARD.drop, 34 + CARD.w + CARD.more + CARD.gap + 5, 60, 0],
      [6050, 40, 58, 0],
      [CARD.hold, 40, 58, 1],
      [6900, 40, 58, 1],
      [7050, 40, 58, 0],
      [7500, 30, 86, 0],
    ]),
  ],
};

/* ───────── 구간 반복: 지금 위치를 시작과 끝으로 찍는다 ───────── */

const LOOP = { x: 14, w: 132, y: 44, h: 8, run: 400, start: 1500, end: 3300, turns: 2, ms: 7600 };
const SPEED = 0.028;
const BUTTON = { y: 68, w: 42, h: 17, start: 34, end: 84 };

/** 재생 위치. 끝을 찍은 뒤에는 그 사이만 되풀이한다 @param {number} ms */
function headAt(ms) {
  "worklet";
  const { x, run, start, end, turns } = LOOP;
  const from = x + 8;
  const at = (t) => from + Math.max(0, t - run) * SPEED;
  if (ms < end) return at(ms);
  const turn = end - start;
  const into = ms - end;
  if (into >= turn * turns) return from;
  return at(start) + (into % turn) * SPEED;
}
/** @param {number} at 찍은 때 @param {number} ms */
function pinAt(at, ms) {
  "worklet";
  const { x, y, h, run, end, start, turns } = LOOP;
  if (ms < at || ms >= end + (end - start) * turns) return NONE;
  const left = x + 8 + (at - run) * SPEED;
  return box(left - 0.9, y - 4, 1.8, h + 8, 0.9);
}
const WAVE = Array.from({ length: 33 }, (_, i) => {
  const h = 4 + Math.abs(Math.sin(i * 1.7) * 6 + Math.sin(i * 0.6) * 5);
  return `M${16 + i * 4} ${n(24 - h / 2)}v${n(h)}`;
}).join("");

/** @type {Clip} */
const loop = {
  title: k("구간 반복 정하기"),
  ms: LOOP.ms,
  steps: [
    { at: 0, still: 1500, text: k("반복할 곳이 나올 때 시작 누르기") },
    { at: 1900, still: 3280, text: k("끝나는 곳에서 끝 누르기") },
    { at: 3700, still: 4400, text: k("그 사이만 되풀이") },
  ],
  words: [
    { text: k("시작"), x: BUTTON.start + BUTTON.w / 2, y: BUTTON.y + BUTTON.h / 2, w: BUTTON.w },
    { text: k("끝"), x: BUTTON.end + BUTTON.w / 2, y: BUTTON.y + BUTTON.h / 2, w: BUTTON.w },
  ],
  layers: [
    { d: WAVE, stroke: "edge", width: 1.8 },
    { d: box(LOOP.x, LOOP.y, LOOP.w, LOOP.h, 4), fill: "faint" },
    {
      fill: "blue",
      d: (ms) => {
        "worklet";
        const { start, end, turns, x, y, h, run } = LOOP;
        if (ms < start || ms >= end + (end - start) * turns) return NONE;
        const from = x + 8 + (start - run) * SPEED;
        return box(from, y, (Math.min(ms, end) - start) * SPEED, h, 1);
      },
    },
    {
      fill: "blue",
      d: (ms) => {
        "worklet";
        return pinAt(LOOP.start, ms) + pinAt(LOOP.end, ms);
      },
    },
    {
      fill: "white",
      d: (ms) => {
        "worklet";
        const x = headAt(ms);
        return box(x - 0.8, 10, 1.6, LOOP.y + LOOP.h - 6, 0.8) + dot(x, 10, 2.6);
      },
    },
    { d: box(BUTTON.start, BUTTON.y, BUTTON.w, BUTTON.h, 5) + box(BUTTON.end, BUTTON.y, BUTTON.w, BUTTON.h, 5), fill: "faint" },
    {
      stroke: "blue",
      width: 1.2,
      d: (ms) => {
        "worklet";
        const { start, end, turns } = LOOP;
        if (ms < start || ms >= end + (end - start) * turns) return NONE;
        return box(BUTTON.start, BUTTON.y, BUTTON.w, BUTTON.h, 5) + (ms >= end ? box(BUTTON.end, BUTTON.y, BUTTON.w, BUTTON.h, 5) : "");
      },
    },
    ...finger([
      [150, 84, 94, 0],
      [1300, 58, 79, 0],
      [LOOP.start, 58, 79, 1],
      [1700, 58, 79, 0],
      [3000, 108, 79, 0],
      [LOOP.end, 108, 79, 1],
      [3500, 108, 79, 0],
      [4000, 130, 92, 0],
    ]),
  ],
};

/** 설정의 "사용법 영상"에서도 이 순서대로 넘긴다 @type {Record<ClipId, Clip>} */
export const CLIPS = { select, pose, curve, card: cardClip, loop };
export const CLIP_IDS = /** @type {ClipId[]} */ (Object.keys(CLIPS));

/** 지금 몇 번째 단계인지 @param {Pick<Clip, "steps">} clip @param {number} ms */
export function clipStep({ steps }, ms) {
  "worklet";
  let at = 0;
  for (let i = 1; i < steps.length; i += 1) if (ms >= steps[i].at) at = i;
  return at;
}
