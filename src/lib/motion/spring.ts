/** 용수철. hz: 1초에 출렁이는 횟수, over: 처음 지나치는 만큼 (움직인 거리의 0~1) */
export type Spring = { hz: number; over: number };

/** 거리의 이만큼만 남으면 멈춘 것으로 본다 */
const REST = 0.003;

/** 1초에 잦아드는 빠르기. 반 번 출렁인 자리가 처음 지나친 꼭대기다 */
const fadeOf = ({ hz, over }: Spring) => -2 * hz * Math.log(over);

/** 0 에서 놓은 용수철이 t 초 뒤에 있는 자리. 1 에 선다 */
export function springAt(t: number, spring: Spring): number {
  if (t <= 0) return 0;
  const turn = 2 * Math.PI * spring.hz;
  const fade = fadeOf(spring);
  return 1 - Math.exp(-fade * t) * (Math.cos(turn * t) + (fade / turn) * Math.sin(turn * t));
}

/** 다 잦아들 때까지 걸리는 초 */
export const springTime = (spring: Spring) => -Math.log(REST) / fadeOf(spring);

/**
 * `Animated.timing` 에 넣을 시간과 곡선. wait: 움직이기 전에 붙어 있는 초.
 * 기다림까지 곡선에 넣어 두면 네이티브가 처음부터 끝까지 혼자 움직여서, 화면을 새로 그리느라 바쁜 동안에도 끊기지 않는다.
 */
export function springTiming(spring: Spring, wait = 0) {
  const all = wait + springTime(spring);
  return { duration: all * 1000, easing: (at: number) => (at >= 1 ? 1 : springAt(at * all - wait, spring)) };
}

const STEPS = 26;

/**
 * 시계 하나(0 → 1)로 여러 개를 함께 움직일 때 `interpolate` 에 넣을 표: wait 초 붙어 있다가 떠나는 용수철.
 * all: 시계가 한 번 가는 초 → at: 간 만큼. 0 에서 떠나 1 에 선다
 */
export function springTrack(spring: Spring, wait: number, all: number): { inputRange: number[]; at: number[] } {
  // 표의 칸마다, 떠난 뒤 몇 초인지. 첫 칸은 붙어 있는 동안이다
  const times = [0, ...Array.from({ length: STEPS + 1 }, (_, i) => (i * (all - wait)) / STEPS)];
  const last = times.length - 1;
  return {
    inputRange: times.map((t, i) => (i === 0 ? 0 : i === last ? 1 : (wait + t) / all)),
    at: times.map((t, i) => (i === last ? 1 : springAt(t, spring))),
  };
}
