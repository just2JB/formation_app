/** 창 아래에 놓는 버튼. cancel: 그만두기 (뒤로 가기도 같다), danger: 지우는 일 */
export type DialogButton = { text: string; onPress?: () => void; cancel?: boolean; danger?: boolean };
/** 알리거나 묻는 창. 그만두는 버튼은 맨 뒤에 둔다 */
export type Dialog = { title: string; message?: string; buttons: DialogButton[] };
export type OpenDialog = Dialog & { id: number };

/** 맨 앞이 지금 떠 있는 창 */
let queue: readonly OpenDialog[] = [];
let made = 0;
const listeners = new Set<() => void>();

function set(next: readonly OpenDialog[]) {
  queue = next;
  listeners.forEach((fn) => fn());
}

const wordsOf = ({ title, message, buttons }: Dialog) => JSON.stringify([title, message, buttons.map((one) => one.text)]);

/** 부른 차례로 하나씩 뜬다. 똑같은 창이 떠 있거나 기다리면 더하지 않는다: 버튼을 두 번 두드렸거나 같은 일이 잇달아 안 된 것이다 */
export function openDialog(dialog: Dialog) {
  const words = wordsOf(dialog);
  if (!queue.some((one) => wordsOf(one) === words)) set([...queue, { ...dialog, id: ++made }]);
}

/** 창을 닫고 나서 누른 버튼의 일을 한다. 이미 닫은 창이면 아무 일도 하지 않는다 */
export function closeDialog(dialog: OpenDialog, button?: DialogButton) {
  if (queue[0] !== dialog) return;
  set(queue.slice(1));
  button?.onPress?.();
}

export const currentDialog = () => queue[0] ?? null;

export function subscribeDialogs(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
