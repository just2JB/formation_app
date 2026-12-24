/** 재생기에 위치를 다시 묻는 간격 */
const ASK_MS = 200;
/** 이보다 많이 어긋나면 천천히 맞추지 않고 바로 옮긴다 */
const JUMP_MS = 80;
/** 물을 때마다 어긋난 만큼 가운데 이 비율만 고친다 (한 번에 맞추면 점이 툭 튄다) */
const EASE = 0.3;

/**
 * 재생 중인 음원의 위치를 어림하는 시계.
 *
 * 재생기에 위치를 물으면 안드로이드에서는 화면 스레드가 답할 때까지 멈춰 기다려야 한다. 프레임마다 물으면 그것만으로
 * 화면이 끊기므로 가끔만 묻고, 그 사이는 배속만큼 흐른 것으로 친다.
 *
 * @param {() => number} ask  재생기가 말하는 지금 위치 (ms)
 * @param {() => number} [now]
 */
export function createSongClock(ask, now = () => performance.now()) {
  /** 마지막으로 맞춘 곡 위치와 그때의 시각 */
  let at = 0;
  let wall = 0;
  let rate = 1;
  let askedAt = 0;
  /** 지난번 답. 다음 답이 그대로면 소리가 흐르지 않는 것 (막 틀었거나, 받는 중이거나, 다른 앱이 소리를 가져갔다) */
  let heard = null;
  let flowing = false;
  let last = 0;

  return {
    /** 틀거나 자리를 옮겼을 때. 소리가 정말 흐르기 시작할 때까지는 프레임마다 묻는다 */
    reset() {
      heard = null;
      flowing = false;
    },
    /** 지금 곡 위치 (ms). 배속을 바꾼 순간에도 한 번 읽어 두어야 그때부터 새 속도로 센다 */
    read(speed = 1) {
      const t0 = now();
      if (speed !== rate) {
        at += (t0 - wall) * rate;
        wall = t0;
        rate = speed;
      }
      if (flowing && t0 - askedAt < ASK_MS) {
        last = Math.max(last, at + (t0 - wall) * rate);
        return last;
      }
      const raw = ask();
      const t1 = now();
      // 답이 언제 것인지는 묻고 듣는 사이로 본다
      const mid = (t0 + t1) / 2;
      const moved = heard != null && raw !== heard;
      heard = raw;
      askedAt = t1;
      const guess = at + (mid - wall) * rate;
      wall = mid;
      if (!moved) {
        flowing = false;
        at = raw;
        last = raw;
        return raw;
      }
      const near = flowing && Math.abs(raw - guess) <= JUMP_MS;
      flowing = true;
      at = near ? guess + (raw - guess) * EASE : raw;
      const here = at + (t1 - mid) * rate;
      // 조금 늦추는 것은 잠깐 서 있는 것으로 (점이 뒤로 가지 않게)
      last = near ? Math.max(last, here) : here;
      return last;
    },
  };
}

/** 이만큼 읽지 않았으면 다른 앱에 다녀온 것으로 본다 (재생 중에는 프레임마다 읽는다) */
const AWAY_MS = 1000;

/**
 * 음원이 없을 때의 앱 안 시계.
 * 음원은 다른 앱에 가 있는 동안 스스로 멈췄다가 돌아오면 이어진다. 이 시계도 그동안은 세지 않는다.
 *
 * @param {() => number} [now]
 */
export function createInnerClock(now = () => performance.now()) {
  let at = 0;
  let wall = 0;
  let readAt = 0;

  return {
    /** 지금부터 이 자리에서 센다 @param {number} ms */
    set(ms) {
      at = ms;
      wall = now();
      readAt = wall;
    },
    /** 조금 옮긴다 @param {number} ms */
    nudge(ms) {
      at += ms;
    },
    /** 지금 곡 위치 (ms) */
    read(rate = 1) {
      const t = now();
      if (t - readAt > AWAY_MS) wall += t - readAt;
      readAt = t;
      return at + (t - wall) * rate;
    },
  };
}
