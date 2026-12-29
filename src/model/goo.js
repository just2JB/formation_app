/**
 * 젤리 도우미가 녹아서 버튼 둘레를 감싸는 고리의 계산.
 *
 * 화면(JS)은 "여기를 감싸라"라고 한 번만 알리고(GooOrder), 그리는 쪽이 프레임마다 이어서 움직인다(gooStep).
 * 그래서 화면이 바뀌느라 JS 가 바빠도 끊기지 않는다. 다 멎으면 live 가 false 가 되고, 그때부터는 부르지 않는다.
 * 고리의 점은 고리 가운데가 (0, 0) 이다. 가운데는 뷰를 옮겨서 맞춘다: 그림 칸이 화면만큼 커지지 않는다.
 *
 * @typedef {{ x: number, y: number, w: number, h: number, r: number }} GooBox 감쌀 테두리: 가운데 · 크기 · 모서리
 * @typedef {{ no: number, job: number, wave: number, kind: "wrap" | "out" | "hide", box: GooBox, at: number, pull: number, still: boolean }} GooOrder
 *   no: 몇 번째 알림 · job: 몇 번째 할 일 · wave: 물결친 횟수. 한 프레임에 여러 번 알려도 앞의 것을 잃지 않게 따로 센다
 *   at: 눈이 있는 혹의 자리 (둘레의 0~1) · pull: 끌라고 늘어나는 길이 · still: 동작 줄이기
 * @typedef {{ no: number, job: number, wave: number, on: boolean, out: boolean, live: boolean, p: number[], v: number[], to: number[], wrap: number, met: boolean, amp: number, age: number, pull: number }} GooState
 * @typedef {"smooth" | "wave" | "echo" | "tape" | "stitch" | "bulbs"} GooLook 테두리의 모습
 *   p · v · to: 아래 순서대로 자리 · 빠르기 · 갈 곳 · wrap: 둘레를 감싼 정도 · met: 양 끝이 만났는지 · amp: 물결
 */

/** p · v · to 의 순서: 가운데 x · y, 폭, 높이, 모서리, 혹의 자리, 혹의 높이, 맞은편에서 만날 때 부푸는 높이 */
const AT = 5;
const BUMP = 6;
const MEET = 7;
const STIFF = [170, 170, 190, 190, 170, 110, 230, 230];
const DAMP = [23, 23, 22, 22, 22, 15, 10, 10];

/** 테두리 두께 · 혹 높이 (px) */
export const GOO_LINE = 4.2;
export const GOO_BUMP = 17;
/** 모습마다의 두께. 테이프는 모서리도 각지다 */
const THICK = { smooth: GOO_LINE, wave: GOO_LINE, echo: GOO_LINE, tape: 7.5, stitch: 6.5, bulbs: 3.4 };
export const TAPE_R = 7;
/** 테두리 위에 올라앉은 캐릭터의 크기 */
export const GOO_RIDER = 30;
/** 고리 밖으로 가장 멀리 나가는 길이. 그림 칸은 이만큼 더 크다 */
export const GOO_ROOM = 64;
const BUMP_START = 30;
/** 양쪽으로 흘러 다 감싸기까지 (초) */
const WRAP_S = 0.5;
const OUT_S = 0.2;
/** 끌라고 늘어나는 때 (ms) */
const PULLS = [500, 1250, 2300];
const PULL_MS = 330;
const BLINK_AT = 1500;
const BLINK_MS = 120;
const FRAME_MAX_MS = 34;

/** @type {GooState} */
export const GOO_START = {
  no: 0,
  job: 0,
  wave: 0,
  on: false,
  out: false,
  live: false,
  p: [0, 0, 0, 0, 0, 0, 0, 0],
  v: [0, 0, 0, 0, 0, 0, 0, 0],
  to: [0, 0, 0, 0, 0, 0, 0, 0],
  wrap: 0,
  met: false,
  amp: 0,
  age: 0,
  pull: 0,
};

/** 둥근 사각형의 둘레 @param {number} w @param {number} h @param {number} r */
export function around(w, h, r) {
  "worklet";
  return 2 * (w - 2 * r) + 2 * (h - 2 * r) + 2 * Math.PI * r;
}

/**
 * 둘레를 따라 d 만큼 간 곳과 바깥 방향 [x, y, 밖x, 밖y]. 왼쪽 위 모서리가 끝나는 데서 시계 방향으로
 * @param {number} d @param {number} w @param {number} h @param {number} r
 */
export function rimPoint(d, w, h, r) {
  "worklet";
  const total = around(w, h, r);
  const q = (Math.PI * r) / 2;
  const a = w - 2 * r;
  const b = h - 2 * r;
  const x = -w / 2;
  const y = -h / 2;
  let s = ((d % total) + total) % total;
  let cx = 0;
  let cy = 0;
  let turn = 0;
  if (s < a) return [x + r + s, y, 0, -1];
  s -= a;
  if (s < q) {
    cx = x + w - r;
    cy = y + r;
    turn = -Math.PI / 2;
  } else {
    s -= q;
    if (s < b) return [x + w, y + r + s, 1, 0];
    s -= b;
    if (s < q) {
      cx = x + w - r;
      cy = y + h - r;
    } else {
      s -= q;
      if (s < a) return [x + w - r - s, y + h, 0, 1];
      s -= a;
      if (s < q) {
        cx = x + r;
        cy = y + h - r;
        turn = Math.PI / 2;
      } else {
        s -= q;
        if (s < b) return [x, y + h - r - s, -1, 0];
        s -= b;
        cx = x + r;
        cy = y + r;
        turn = Math.PI;
      }
    }
  }
  const angle = turn + (r > 0 ? s / r : 0);
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);
  return [cx + nx * r, cy + ny * r, nx, ny];
}

/**
 * 위나 아래 변에서 왼쪽부터 fx(0~1) 만큼 간 곳이 둘레의 어디인지 (0~1)
 * @param {GooBox} box @param {"top" | "bottom"} side @param {number} fx
 */
export function rimAt({ w, h, r }, side, fx) {
  const flat = w - 2 * r;
  const along = Math.max(0, Math.min(flat, w * fx - r));
  const total = around(w, h, r);
  if (total <= 0) return 0;
  return (side === "top" ? along : flat + Math.PI * r + (h - 2 * r) + (flat - along)) / total;
}

/** @param {GooState} s @param {GooOrder} order @returns {GooState} */
function obey(s, order) {
  "worklet";
  const { no, job, wave, kind, box, at, pull, still } = order;
  const told = { no, job, wave };
  if (kind === "hide" || (kind === "out" && (still || !s.on))) return { ...GOO_START, ...told };
  if (kind === "out") {
    const to = s.to.slice();
    to[BUMP] = 0;
    return { ...s, ...told, out: true, live: true, to };
  }
  const fresh = !s.on || s.out;
  // 다른 요소로 옮길 때 혹은 가까운 쪽으로 돈다
  const near = fresh || still ? at : at + Math.round(s.p[AT] - at);
  const to = [box.x, box.y, box.w, box.h, box.r, near, GOO_BUMP, 0];
  const none = [0, 0, 0, 0, 0, 0, 0, 0];
  const base = { ...told, on: true, out: false, to, age: 0, pull: still ? 0 : pull };
  if (still) return { ...base, live: false, p: to, v: none, wrap: 1, met: true, amp: 0 };
  if (fresh) {
    const p = to.slice();
    p[BUMP] = BUMP_START;
    return { ...base, live: true, p, v: none, wrap: 0, met: false, amp: 2.5 };
  }
  const v = s.v.slice();
  v[BUMP] += 60;
  return { ...base, live: true, p: s.p, v, wrap: Math.max(s.wrap, 0.6), met: s.met, amp: 4 };
}

/** 물결치기 @param {GooState} s @param {GooOrder} order @returns {GooState} */
function sway(s, order) {
  "worklet";
  const { no, wave, still } = order;
  if (!s.on || s.out || still) return { ...s, no, wave };
  const v = s.v.slice();
  v[BUMP] += 130;
  return { ...s, no, wave, live: true, v, amp: Math.max(s.amp, 5) };
}

/**
 * 한 프레임 뒤의 고리
 * @param {GooState} state @param {GooOrder} order 마지막 알림 @param {number} frameMs @returns {GooState}
 */
export function gooStep(state, order, frameMs) {
  "worklet";
  const s = order.job !== state.job ? obey(state, order) : order.wave !== state.wave ? sway(state, order) : state;
  if (!s.live) return s;
  const ms = Math.min(FRAME_MAX_MS, Math.max(0, frameMs));
  const dt = ms / 1000;
  const age = s.age + ms;
  const p = s.p.slice();
  const v = s.v.slice();
  let { wrap, met, amp } = s;
  let live = age < BLINK_AT + BLINK_MS + 40;

  let stretch = 0;
  if (s.pull > 0) {
    for (const from of PULLS) if (age > from && age < from + PULL_MS) stretch = s.pull;
    if (age < PULLS[PULLS.length - 1] + PULL_MS + 40) live = true;
  }
  if (!s.out) {
    if (wrap < 1) wrap = Math.min(1, wrap + dt / WRAP_S);
    else if (!met) {
      met = true;
      v[MEET] = 150;
      amp = 3.5;
    }
  }
  for (let i = 0; i < p.length; i += 1) {
    const goal = s.to[i] + (i === BUMP ? stretch : 0);
    for (let n = 0; n < 3; n += 1) {
      v[i] += (((goal - p[i]) * STIFF[i] - v[i] * DAMP[i]) * dt) / 3;
      p[i] += (v[i] * dt) / 3;
    }
    const tiny = i === AT ? 0.0004 : 0.05;
    if (Math.abs(v[i]) > tiny * 10 || Math.abs(goal - p[i]) > tiny) live = true;
    else {
      p[i] = goal;
      v[i] = 0;
    }
  }
  amp *= Math.exp(-dt * 2.3);
  if (amp < 0.08) amp = 0;
  if (amp > 0 || wrap < 1 || !met) live = true;
  if (s.out) {
    wrap -= dt / OUT_S;
    if (wrap <= 0) return { ...GOO_START, no: s.no, job: s.job, wave: s.wave };
    live = true;
  }
  return { ...s, p, v, wrap, met, amp, age, live };
}

/** 그릴 크기: 튀는 동안에도 뒤집히지 않게 @param {GooState} s */
function shape(s) {
  "worklet";
  const w = Math.max(8, s.p[2]);
  const h = Math.max(8, s.p[3]);
  return { w, h, r: Math.max(2, Math.min(s.p[4], w / 2, h / 2)) };
}

const round = (/** @type {number} */ n) => {
  "worklet";
  return Math.round(n * 10) / 10;
};

/** 물결 테두리에서 밖으로 나간 길이. 바퀴 수가 맞아 이음매가 없다 @param {GooLook} look @param {number} z @param {number} total */
function drift(look, z, total) {
  "worklet";
  return look === "wave" ? 1.2 * (1 + Math.cos((z / total) * 2 * Math.PI * Math.max(6, Math.round(total / 20)))) : 0;
}

/**
 * 고리의 모양 (svg path, 가운데가 0,0). 안쪽 테두리를 거꾸로 돌아 가운데가 빈다
 * @param {GooState} s @param {GooLook} [look] @param {boolean} [ridden] 캐릭터가 올라앉는다: 혹은 끌라고 늘어날 때만 솟는다
 */
export function gooPath(s, look = "smooth", ridden = false) {
  "worklet";
  if (!s.on) return "M0 0";
  const { w, h, r } = shape(s);
  const total = around(w, h, r);
  const count = Math.round(Math.min(200, Math.max(90, total / 4)));
  const ease = 1 - (1 - s.wrap) * (1 - s.wrap);
  /** 양쪽으로 흘러간 맨 앞 */
  const front = ease * (total / 2 + 8);
  const bump = ridden ? Math.max(0, s.p[BUMP] - GOO_BUMP) : s.p[BUMP];
  const wide = ridden ? 13 : 13 + Math.max(0, GOO_BUMP - bump) * 0.4;
  const [, , ux, uy] = rimPoint(s.p[AT] * total, w, h, r);
  let outer = "";
  let inner = "";
  for (let i = 0; i <= count; i += 1) {
    const z = (i / count - 0.5) * total;
    const far = Math.abs(z);
    const [x, y, nx, ny] = rimPoint(s.p[AT] * total + z, w, h, r);
    let thick = THICK[look] * Math.max(0, Math.min(1, (front - far) / 9));
    // 흘러가는 앞머리는 방울처럼 도톰하다
    if (s.wrap < 1 && !s.out) thick += 4 * Math.exp(-(((far - front + 9) / 8) ** 2));
    // 혹은 한쪽으로만 솟는다: 작은 동그라미에서 부채꼴로 퍼지지 않게
    const rise = bump * Math.exp(-((far / wide) ** (bump > 24 ? 2 : 3)));
    thick += s.p[MEET] * Math.exp(-(((total / 2 - far) / 16) ** 2));
    if (thick + rise > 1) thick += s.amp * Math.sin(far * 0.13 - s.age * 0.017) * 0.55;
    thick = Math.max(0, thick);
    const off = drift(look, z, total);
    const reach = off + thick;
    outer += `${i ? "L" : "M"}${round(x + nx * reach + ux * rise)} ${round(y + ny * reach + uy * rise)}`;
    inner = `${i < count ? "L" : ""}${round(x + nx * off)} ${round(y + ny * off)}${inner}`;
  }
  return `${outer}ZM${inner}Z`;
}

/** 덧그리는 선이 있는 모습인지 @param {GooLook} look */
export const hasTrim = (look) => look === "echo" || look === "stitch" || look === "bulbs";

/** 고리에 덧그리는 선 하나: 울림의 바깥 선 · 박음질의 땀 · 전구 @param {GooState} s @param {GooLook} look */
export function gooTrim(s, look) {
  "worklet";
  if (!s.on || s.out || s.wrap <= 0) return "M0 0";
  const { w, h, r } = shape(s);
  const total = around(w, h, r);
  const front = (1 - (1 - s.wrap) * (1 - s.wrap)) * (total / 2 + 8);
  const start = s.p[AT] * total;
  let d = "";
  if (look === "echo") {
    const count = Math.round(Math.min(120, Math.max(48, total / 6)));
    const off = 3 + 6 * s.wrap + s.amp * 0.8;
    let pen = "M";
    for (let i = 0; i <= count; i += 1) {
      const z = (i / count - 0.5) * total;
      if (Math.abs(z) > front) continue;
      const [x, y, nx, ny] = rimPoint(start + z, w, h, r);
      d += `${pen}${round(x + nx * off)} ${round(y + ny * off)}`;
      pen = "L";
    }
    return d || "M0 0";
  }
  const bulbs = look === "bulbs";
  const count = Math.max(6, Math.round(total / (bulbs ? 15 : 9)));
  const mid = THICK[look] / 2;
  const half = bulbs ? 0.05 : (total / count) * 0.24;
  for (let i = 0; i < count; i += 1) {
    const z = ((i + 0.5) / count - 0.5) * total;
    if (Math.abs(z) > front - 6) continue;
    const [x, y, nx, ny] = rimPoint(start + z, w, h, r);
    const cx = x + nx * mid;
    const cy = y + ny * mid;
    // 바깥 방향과 직각으로 짧게 긋는다. 전구는 둥근 끝만 보인다
    d += `M${(cx + ny * half).toFixed(2)} ${(cy - nx * half).toFixed(2)}L${(cx - ny * half).toFixed(2)} ${(cy + nx * half).toFixed(2)}`;
  }
  return d || "M0 0";
}

/** 테두리 위에 올라앉은 캐릭터 [x, y, 폭 배율, 높이 배율] @param {GooState} s @param {GooLook} look */
export function gooRider(s, look) {
  "worklet";
  if (!s.on) return [0, 0, 0, 0];
  const { w, h, r } = shape(s);
  const total = around(w, h, r);
  const [x, y, nx, ny] = rimPoint(s.p[AT] * total, w, h, r);
  const rate = s.p[BUMP] / GOO_BUMP;
  const more = Math.max(0, s.p[BUMP] - GOO_BUMP);
  const far = drift(look, 0, total) + THICK[look] + GOO_RIDER / 2 - 2 + more * 0.7;
  const tall = Math.max(0, rate < 1 ? rate : Math.min(1.25, 1 + (rate - 1) * 0.2));
  return [x + nx * far, y + ny * far, rate < 1 ? tall : 2 - tall, tall];
}

/** 혹 위의 두 눈 (굵은 선 둘) @param {GooState} s */
export function gooEyes(s) {
  "worklet";
  const bump = s.p[BUMP];
  if (!s.on || s.out || bump <= 9) return "M0 0";
  const { w, h, r } = shape(s);
  const [x, y, nx, ny] = rimPoint(s.p[AT] * around(w, h, r), w, h, r);
  const lift = Math.min(bump * 0.52, bump - 7);
  const cx = x + nx * lift;
  const cy = y + ny * lift;
  const half = s.age > BLINK_AT && s.age < BLINK_AT + BLINK_MS ? 0.2 : 1.7;
  return `M${round(cx - 4.2)} ${round(cy - half)}V${round(cy + half)}M${round(cx + 4.2)} ${round(cy - half)}V${round(cy + half)}`;
}
