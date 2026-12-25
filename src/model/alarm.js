/**
 * 때가 되면 한 번 부르는 시계.
 *
 * 안드로이드는 앱이 화면에 없으면 타이머(setTimeout)가 멈춘다. 그동안에도 재생기가 보내는 소식은 오므로,
 * 소식을 받을 때마다 check 를 부르면 그사이에 지난 때를 거기서 울린다.
 *
 * @param {() => void} ring
 */
export function createAlarm(ring) {
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;
  let due = 0;

  function drop() {
    if (timer) clearTimeout(timer);
    timer = null;
  }
  function go() {
    drop();
    ring();
  }

  return {
    /** @param {number} ms */
    set(ms) {
      drop();
      due = Date.now() + ms;
      timer = setTimeout(go, ms);
    },
    drop,
    check() {
      if (timer && Date.now() >= due) go();
    },
    waits: () => timer != null,
  };
}
