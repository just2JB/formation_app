/** 플레이어에서 한 파일을 다 튼 다음: 반복 방법과, 이어서 틀 차례 */

/** 반복 방법. 기기에는 이 숫자로 남긴다 */
export const REPEAT = { off: 0, all: 1, one: 2 };
const TURNS = [REPEAT.off, REPEAT.all, REPEAT.one];

/** 반복 버튼을 누를 때마다: 안 함 → 전체 → 1곡 → 안 함 */
export const nextRepeat = (mode) => TURNS[(TURNS.indexOf(mode) + 1) % TURNS.length];

/**
 * 지금 파일과 같은 곳(같은 폴더, 또는 폴더 밖)에 든 파일들을 트는 차례로.
 * order: 플레이어를 열 때 목록에 보이던 순서. 트는 동안 최근에 연 것이 앞으로 와도 차례는 그대로 둔다
 */
export function playerQueue({ loose, folders }, order, id) {
  const folder = folders.find(({ items }) => items.some((one) => one.id === id));
  const rank = new Map(order.map((one, i) => [one, i]));
  const at = (one) => rank.get(one) ?? order.length;
  return {
    inFolder: folder != null,
    ids: (folder ? folder.items : loose).map((one) => one.id).sort((a, b) => at(a) - at(b)),
  };
}

/** 차례에서 step 칸 옆에 있는 파일. 끝에서는 처음으로 이어진다 (혼자면 null) */
export function besideInQueue(ids, id, step) {
  const at = ids.indexOf(id);
  return at < 0 || ids.length < 2 ? null : ids[(at + step + ids.length) % ids.length];
}
