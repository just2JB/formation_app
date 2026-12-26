/** 목록에 늘어놓은 카드의 자리: 끌어다 놓은 곳에 어느 카드가 있는지 */

/**
 * @typedef {{
 *   cols: number,
 *   width: number,
 *   height: number,
 *   gap: number,
 *   rowGap: number,
 *   left: number,
 *   top: number,
 * }} CardGrid  width · height: 카드 하나 · gap: 옆 카드와의 사이 · rowGap: 아래 줄과의 사이 · left · top: 첫 카드의 자리
 */

/**
 * 이 점에 놓인 카드의 번호. 카드 사이나 바깥이면 -1
 * @param {CardGrid} grid
 * @param {number} count
 * @param {number} x 목록 안에서의 자리 (스크롤해서 올라간 만큼 더한 값)
 * @param {number} y
 */
export function cardAt({ cols, width, height, gap, rowGap, left, top }, count, x, y) {
  const col = Math.floor((x - left) / (width + gap));
  const row = Math.floor((y - top) / (height + rowGap));
  if (col < 0 || col >= cols || row < 0) return -1;
  if (x - left - col * (width + gap) > width || y - top - row * (height + rowGap) > height) return -1;
  const index = row * cols + col;
  return index < count ? index : -1;
}
