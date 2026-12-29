/* 대형을 여는 동안, 표시(▶)로 선 여섯 사람이 차례로 서는 대형 */

type Spot = [x: number, y: number];

/** 점의 지름. 앱 아이콘을 36 × 36 에 그린 크기이고, 자리는 모두 아이콘의 한가운데에서 잰다 */
export const DOT = 7.6;
/** 나란히 선 사람 사이 · 한 줄 앞이나 뒤까지 */
const GAP = 10.4;
const ROW = (GAP * Math.sqrt(3)) / 2;

const MARK: Spot[] = [[-7.8, -9], [-7.8, 0], [-7.8, 9], [0, -4.5], [0, 4.5], [7.8, 0]];

/**
 * 표시 → 한 줄 → V → 원 → 표시. 자리의 차례가 사람이다.
 * 마지막 사람은 표시의 맨 앞에 서는 빨간 점이라 제자리로 돌아온다. 나머지는 서로 같아서, 자리를 바꿔 돌아와도 처음과 똑같아 보인다
 */
export const POSES: Spot[][] = [
  MARK,
  [[-2.5 * GAP, 0], [-1.5 * GAP, 0], [-0.5 * GAP, 0], [0.5 * GAP, 0], [1.5 * GAP, 0], [2.5 * GAP, 0]],
  [[-1.9 * GAP, -7], [-1.2 * GAP, 0], [-0.5 * GAP, 7], [0.5 * GAP, 7], [1.2 * GAP, 0], [1.9 * GAP, -7]],
  [[0.5 * GAP, -ROW], [-0.5 * GAP, -ROW], [-GAP, 0], [-0.5 * GAP, ROW], [0.5 * GAP, ROW], [GAP, 0]],
  [3, 0, 1, 2, 4, 5].map((person) => MARK[person]),
];

/** 어느 대형이든 들어가는 크기 */
export const POSE_BOX = { w: 5 * GAP + DOT, h: 2 * ROW + DOT };
