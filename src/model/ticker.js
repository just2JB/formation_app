/**
 * 자주 바뀌는 숫자 하나 (재생 위치). 상태(state)로 두면 바뀔 때마다 화면 전체를 다시 그리므로,
 * 필요한 곳만 구독해서 자기 것만 고친다 (lib/hooks/useTicker.ts).
 *
 * @typedef {{ get: () => number, set: (next: number) => void, subscribe: (fn: () => void) => () => void }} Ticker
 *
 * @param {number} [initial]
 * @returns {Ticker}
 */
export function createTicker(initial = 0) {
  let value = initial;
  /** @type {Set<() => void>} */
  const listeners = new Set();
  return {
    get: () => value,
    set(next) {
      if (next === value) return;
      value = next;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
