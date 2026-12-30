/**
 * 도우미가 버튼 둘레에 두르는 테두리의 그림.
 *
 * 멎어 있는 그림이라 버튼마다 한 번만 만든다. 움직이는 것은 이 그림을 담은 뷰(옮기기 · 투명도)뿐이라 끊기지 않는다.
 * 가운데가 (0, 0) 이다.
 *
 * @typedef {"smooth" | "wave" | "echo" | "tape" | "stitch" | "bulbs"} RingLook
 * @typedef {{ d: string, width: number, color?: string, opacity?: number, dash?: string }} RingLine
 *   color: 없으면 도우미의 색 · dash: 끊어 긋는 길이
 */

const LINE = 3.4;
/** 모습마다의 두께 */
const THICK = { smooth: LINE, wave: LINE, echo: LINE, tape: 7, stitch: 6.4, bulbs: 3 };
/** 테이프는 모서리가 각지다 */
const TAPE_R = 7;
const WAVE = 1.2;
/** 울림의 바깥 선까지 */
const ECHO = 8;
/** 버튼 밖으로 가장 멀리 나가는 길이. 그림 칸은 이만큼 더 크다 */
export const RING_ROOM = 12;

/** 둥근 사각형의 둘레 @param {number} w @param {number} h @param {number} r */
const around = (w, h, r) => 2 * (w - 2 * r) + 2 * (h - 2 * r) + 2 * Math.PI * r;
const f = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/** 둥근 사각형. 위 변의 왼쪽 끝에서 시계 방향으로 @param {number} w @param {number} h @param {number} r */
function roundBox(w, h, r) {
  const [x, y] = [w / 2, h / 2];
  const turn = (/** @type {number} */ tx, /** @type {number} */ ty) => `A${f(r)} ${f(r)} 0 0 1 ${f(tx)} ${f(ty)}`;
  return `M${f(r - x)} ${f(-y)}H${f(x - r)}${turn(x, r - y)}V${f(y - r)}${turn(x - r, y)}H${f(r - x)}${turn(-x, y - r)}V${f(r - y)}${turn(r - x, -y)}Z`;
}

/** 둘레를 따라 d 만큼 간 곳과 바깥 방향 @param {number} d @param {number} w @param {number} h @param {number} r */
function rimPoint(d, w, h, r) {
  const q = (Math.PI * r) / 2;
  let s = d;
  // 변 하나와 그다음 모서리씩, 위 · 오른쪽 · 아래 · 왼쪽
  for (let side = 0; side < 4; side += 1) {
    const [long, deep] = side % 2 ? [h, w] : [w, h];
    const flat = long - 2 * r;
    const turned = s > flat;
    const angle = turned && r > 0 ? Math.min(s - flat, q) / r : 0;
    if (s <= flat + q || side === 3) {
      const along = (turned ? flat : s) + r - long / 2 + (turned ? r * Math.sin(angle) : 0);
      const out = deep / 2 - (turned ? r * (1 - Math.cos(angle)) : 0);
      const [nx, ny] = [Math.sin(angle), -Math.cos(angle)];
      // 위 변에서의 자리를 옆으로 눕힌다
      return [
        [along, -out, nx, ny],
        [out, along, -ny, nx],
        [-along, out, -nx, -ny],
        [-out, -along, ny, -nx],
      ][side];
    }
    s -= flat + q;
  }
  return [0, 0, 0, 0];
}

/** 물결: 바퀴 수가 맞아 이음매가 없다 @param {number} w @param {number} h @param {number} r */
function waveBox(w, h, r) {
  const total = around(w, h, r);
  const turns = Math.max(6, Math.round(total / 20));
  const count = turns * 8;
  let d = "";
  for (let i = 0; i < count; i += 1) {
    const [x, y, nx, ny] = rimPoint((i / count) * total, w, h, r);
    const off = WAVE * Math.cos((i / 8) * 2 * Math.PI);
    d += `${i ? "L" : "M"}${f(x + nx * off)} ${f(y + ny * off)}`;
  }
  return `${d}Z`;
}

/**
 * 이 크기의 버튼을 감싸는 선들. 아래에 깔릴 것부터
 * @param {RingLook} look @param {{ w: number, h: number, r: number }} box 선의 안쪽 테두리
 * @returns {RingLine[]}
 */
export function ringLines(look, box) {
  const width = THICK[look];
  const inner = look === "tape" ? Math.min(box.r, TAPE_R) : box.r;
  const drift = look === "wave" ? WAVE : 0;
  /** 안쪽 테두리에서 이만큼 밖의 둥근 사각형 */
  const grown = (/** @type {number} */ by) => /** @type {[number, number, number]} */ ([box.w + by * 2, box.h + by * 2, inner + by]);
  const mid = grown(width / 2 + drift);
  if (look === "wave") return [{ d: waveBox(...mid), width }];
  const line = { d: roundBox(...mid), width };
  if (look === "echo") return [line, { d: roundBox(...grown(ECHO)), width: 2, opacity: 0.45 }];
  const total = around(...mid);
  if (look === "stitch") {
    const step = total / Math.max(6, Math.round(total / 9));
    return [line, { d: line.d, width: 2, color: "#ffffff", dash: `${(step * 0.48).toFixed(3)} ${(step * 0.52).toFixed(3)}` }];
  }
  // 전구는 둥근 끝만 보인다
  if (look === "bulbs") return [line, { d: line.d, width: 6, color: "#fff1c9", dash: `0.1 ${(total / Math.max(6, Math.round(total / 15)) - 0.1).toFixed(3)}` }];
  return [line];
}

/** 캐릭터의 크기와 테두리 위에 앉은 높이 (버튼을 감싼 선에서 캐릭터 가운데까지) */
export const RIDER = 30;
const SIT = { top: 16, bottom: 18 };

/**
 * 테두리 위에 앉은 캐릭터의 가운데
 * @param {{ x: number, y: number, w: number, h: number }} box 가운데와 크기 @param {"top" | "bottom"} side @param {number} fx 왼쪽부터 몇 번째 자리인지 (0~1)
 */
export function riderAt({ x, y, w, h }, side, fx) {
  return { x: x + (fx - 0.5) * w, y: side === "top" ? y - h / 2 - SIT.top : y + h / 2 + SIT.bottom };
}
