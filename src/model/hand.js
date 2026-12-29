/** 손 그림. 집게손가락 끝이 (0, 0) 이고 아래로 뻗는다. 첫 점만 빼고 모두 앞 점에서 잰 자리라, 첫 점을 옮기면 통째로 옮겨 간다 */
const START = [-4.2, 0.6];
const REST = [
  ["a", 4.2, 4.2, 0, 0, 1, 8.4, 0],
  ["v", 13],
  ["c", 0, -3.2, 6, -3.2, 6, 0.4],
  ["v", 1.4],
  ["c", 0, -2.8, 5.6, -2.6, 5.6, 0.8],
  ["v", 1.4],
  ["c", 0, -2.4, 4.8, -2, 4.8, 1.2],
  ["v", 6.4],
  ["c", 0, 6.6, -4, 11, -10.6, 11],
  ["h", -3.2],
  ["c", -3.8, 0, -6.4, -1.4, -8.6, -4.6],
  ["l", -7, -9.4],
  ["c", -2.2, -3.2, 1.4, -6, 4, -3.8],
  ["l", 0.6, 0.6],
];
/** 손이 차지하는 칸 (손가락 끝에서) */
export const HAND_BOX = { x: -14, y: -5, w: 38, h: 46 };

/** @param {number} v */
const short = (v) => Math.round(v * 100) / 100;

/** size 배로 그린 손: 첫 점과, 그 뒤를 잇는 모양 @param {number} size @returns {{ x: number, y: number, rest: string }} */
export function handShape(size) {
  const rest = REST.map(([kind, ...values]) =>
    // 호의 기울기와 방향 표시는 길이가 아니다
    kind + values.map((v, i) => (kind === "a" && i >= 2 && i <= 4 ? v : short(Number(v) * size))).join(" "),
  ).join("");
  return { x: START[0] * size, y: START[1] * size, rest: `${rest}Z` };
}

const whole = handShape(1);
export const HAND = `M${whole.x} ${whole.y}${whole.rest}`;
