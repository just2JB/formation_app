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
 *
 * 계산은 formation/ 에 쓰임새별로 나눠 두고, 쓰는 쪽은 모두 이 파일에서 가져온다.
 */

export { makeId } from "./formation/helpers.js";
export * from "./formation/limits.js";
export * from "./formation/grid.js";
export * from "./formation/stageShape.js";
export * from "./formation/marks.js";
export * from "./formation/stage.js";
export * from "./formation/dancers.js";
export * from "./formation/formations.js";
export * from "./formation/beat.js";
export * from "./formation/document.js";
export * from "./formation/positions.js";
export * from "./formation/timing.js";
export * from "./formation/curves.js";
export * from "./formation/playOptions.js";
export * from "./formation/presetShapes.js";
export * from "./formation/presets.js";
export * from "./formation/selection.js";
export * from "./formation/spacing.js";
export * from "./formation/center.js";
