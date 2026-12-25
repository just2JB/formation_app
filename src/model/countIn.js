import { COUNT_5678, countInLabel, countInLength, countInNumber, gridCount, gridIndexAt, gridTime } from "./formationModel.js";

/** 시작 카운트. 초로 셀 때는 5·6·7·8 이 없어 4초로 센다 */
export const countInSeconds = (option) => (option === COUNT_5678 ? 4 : option);

/** 버튼 · 설정 창에 보일 시작 카운트. inBeats: 박자로 세는지 */
export function shownCountIn(option, inBeats) {
  const value = inBeats ? option : countInSeconds(option);
  return { value, text: countInLabel(value, inBeats ? "박" : "초"), on: value > 0 };
}

/**
 * 박자로 세는 시작 카운트: 음악을 앞에서부터 틀어 두고, 진짜 시작 앞의 박들을 센다.
 *
 * @typedef {{ until: number, first: number, go: number, option: number, fixed: boolean, skip: number }} CountIn
 *   until: 진짜 시작 (ms) · first: 첫 카운트 박 번호 · go: 마지막 카운트 박 번호
 *   fixed: 박 위치와 상관없이 5·6·7·8 의 뒤쪽 숫자를 센다 (skip 개 건너뛰고)
 */

/**
 * 세는 계획. 셀 수 없으면 null.
 * from: 음악을 틀 위치 · countIn: 셀 박 (앞에 셀 박이 없으면 null → 그냥 from 부터)
 * @param {{ grid: any, startAt: number, endMs: number, option: number }} options
 * @returns {{ from: number, countIn: CountIn | null } | null}
 */
export function planCountIn({ grid, startAt, endMs, option }) {
  if (!grid || option <= 0) return null;
  let start = startAt;
  let index = gridIndexAt(start, grid);
  if (gridTime(index + 1, grid) - start < start - gridTime(index, grid)) index += 1;
  while (gridTime(index, grid) < 0) index += 1;
  const snapped = gridTime(index, grid);
  if (snapped < endMs) start = snapped;
  else index = gridIndexAt(start, grid);
  let first = index - countInLength(option);
  // 5·6·7·8: 시작 위치 앞의 5박부터 8까지 센다
  let fromFive = false;
  if (option === COUNT_5678) {
    // 5~8 네 박을 다 셀 수 있게 시작보다 4박 이상 앞의 5박 (6·7·8박에서 시작하면 한 마디 앞)
    let five = index - 4;
    while (five >= index - 11 && gridCount(five, grid).beat !== 5) five -= 1;
    if (five >= index - 11 && gridTime(five, grid) >= 0 && gridCount(five + 3, grid).beat === 8) {
      first = five;
      fromFive = true;
    }
  }
  while (first < index && gridTime(first, grid) < 0) first += 1;
  // 앞에 셀 박이 없다 (곡 맨 앞): 그냥 시작
  if (first >= index) return { from: start, countIn: null };
  return {
    // 첫 카운트 박을 넘어가는 순간을 잡도록 살짝 앞에서 출발
    from: Math.max(0, gridTime(first, grid) - 150),
    countIn: {
      until: start,
      first,
      // 5부터 셀 때는 8까지만 (그 뒤 시작 전 박은 메트로놈만)
      go: fromFive ? Math.min(index - 1, first + 3) : index - 1,
      option,
      // 5·6·7·8: 곡 맨 앞이라 박이 모자라면 뒤쪽 숫자(7·8 등)만 센다
      fixed: option === COUNT_5678 && !fromFive,
      skip: 4 - (index - first),
    },
  };
}

/** 진짜 시작에 닿았는지 (화면이 한 프레임 늦어도 넘어가게 조금 일찍 끝낸다) */
export const countInDone = (countIn, t) => t >= countIn.until - 15;

/**
 * 곡 시각 t 에 보일 숫자. 첫 카운트 앞이거나 다 셌으면 null
 * @param {CountIn} countIn
 */
export function countInAt(countIn, t, grid) {
  const index = gridIndexAt(t, grid);
  if (index < countIn.first || index > countIn.go) return null;
  return countIn.fixed ? countInNumber(countIn.option, index - countIn.first + countIn.skip) : gridCount(index, grid).beat;
}
