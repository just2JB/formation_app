import type { VideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import { useLatest } from "@/lib/hooks/useLatest";
import { followStep, videoAt } from "@/model/stageVideo";

export type VideoWhere = "before" | "in" | "after";

/** 영상이 따라갈 시계 */
export type FollowClock = {
  /** 지금 곡 시각 (ms) */
  now: () => number;
  /** 곡이 실제로 흐르는 중 (준비 · 시작 카운트 · 위치 옮기는 동안은 거짓) */
  running: () => boolean;
  /** 틀어 두어서 곧 흐르기 시작한다 */
  soon: () => boolean;
  /** 시계가 영상 쪽으로 옮겨 올 수 있으면 ms 만큼 옮기고 참 (들리는 것이 영상 소리뿐일 때) */
  nudge?: (ms: number) => boolean;
};

type Options = {
  clock: FollowClock;
  rate: number;
  offsetMs: number;
  durationMs: number;
  /** 영상 소리를 내는 중 */
  loud: boolean;
  /** 시키지 않았는데 영상이 멈췄다 (이어폰의 멈춤 버튼). 없으면 영상만 다시 튼다 */
  onStopped?: () => void;
};

/** 곡 시계를 보는 간격. 곧 흐르기 시작할 때는 늦지 않게 더 자주 본다 */
const LOOK_MS = 100;
const SOON_MS = 25;
/** 재생 중 영상 위치를 재는 간격 (안드로이드는 물을 때마다 화면 스레드를 기다리므로 드물게) */
const CHECK_MS = 250;
/** 틀거나 옮긴 뒤 위치가 믿을 만해질 때까지 */
const START_MS = 300;
const SETTLE_MS = 600;
/** 옮긴 뒤 이어서 나오기까지 늦는 만큼 앞서 옮기되, 이보다 더는 아니다 (초) */
const MAX_LEAD = 0.8;

/**
 * 영상을 곡 시계에 맞춰 따라가게 한다: 틀고 멈추기 · 끌어 옮기기 · 배속 · 반복 구간까지 모두 시계만 보고 따라간다.
 * 재생 프레임마다 화면을 다시 그리지 않게 간격을 두고 확인한다.
 */
export function useVideoFollow(player: VideoPlayer, ready: boolean, options: Options): VideoWhere {
  const [where, setWhere] = useState<VideoWhere>("in");
  const optionsRef = useLatest(options);
  useEffect(() => (ready ? follow(player, () => optionsRef.current, setWhere) : undefined), [player, ready, optionsRef]);
  return where;
}

/** 곡 시계를 보며 재생기를 맞춘다. 돌려주는 함수를 부르면 그만둔다 */
function follow(player: VideoPlayer, now: () => Options, onWhere: (where: VideoWhere) => void) {
  /** 멈춘 채 마지막으로 옮긴 자리 (초). NaN = 아직 없음 */
  let parked = NaN;
  let on = false;
  let rateNow = 0;
  let settled = 0;
  let checked = 0;
  let lead = 0;
  let learn = false;
  /** 시키지 않았는데 멈춰 있는 것을 처음 본 때 */
  let strayAt = 0;
  let last = { at: 0, t: 0 };

  const jump = (at: number, t: number) => {
    player.currentTime = at + lead;
    settled = t + SETTLE_MS;
    learn = true;
  };

  const look = () => {
    const { clock, rate, offsetMs, durationMs, loud, onStopped } = now();
    const spot = videoAt(clock.now(), offsetMs, durationMs);
    const at = spot.at;
    onWhere(spot.where as VideoWhere);
    const t = Date.now();

    if (!clock.running() || spot.where !== "in") {
      if (on) {
        player.pause();
        on = false;
        parked = NaN;
      }
      if (!(Math.abs(at - parked) < 0.02)) {
        player.currentTime = at;
        parked = at;
      }
      return;
    }

    if (!on) {
      on = true;
      rateNow = rate;
      player.playbackRate = rate;
      // 세워 둔 자리에서 그대로 틀면 바로 나온다
      if (Math.abs(at - parked) < 0.25) settled = t + START_MS;
      else jump(at, t);
      player.play();
      last = { at, t };
      return;
    }

    // 반복 구간 처음으로 돌아갔거나 끌어 옮겼다: 재 보지 않고 바로
    const expected = last.at + ((t - last.t) / 1000) * rate;
    last = { at, t };
    if (Math.abs(at - expected) > 0.3) {
      jump(at, t);
      return;
    }
    if (t < settled || t - checked < CHECK_MS) return;
    checked = t;
    // 자리를 물으면 앞서 시킨 일이 다 된 뒤에 답이 온다 (안드로이드). 멈췄는지는 그다음에 본다
    const video = player.currentTime;
    if (!player.playing) {
      if (onStopped && player.status === "readyToPlay") {
        // 다른 앱으로 가는 중에도 영상이 먼저 멈춘다. 곧바로 한 번 더 보고 정한다
        if (t - strayAt < CHECK_MS * 2) onStopped();
        else {
          strayAt = t;
          checked = 0;
        }
        return;
      }
      // 다른 앱에 갔다 오면 영상만 멈춰 있다
      player.play();
    }
    if (learn) {
      learn = false;
      lead = Math.min(MAX_LEAD, Math.max(0, lead - (video - at)));
    }
    const next = followStep(video, at, rate, loud);
    if (next.seek) {
      jump(at, t);
      return;
    }
    // 들리는 것이 영상 소리뿐이면 소리 빠르기는 그대로 두고, 곡 시계를 영상 쪽으로 반씩 옮긴다
    const half = (video - at) / 2;
    const steady = loud && next.rate !== rate && clock.nudge?.(half * 1000);
    if (steady) last.at += half;
    const want = steady ? rate : next.rate;
    if (want !== rateNow) {
      rateNow = want;
      player.playbackRate = want;
    }
  };

  let timer: ReturnType<typeof setTimeout>;
  const again = () => {
    look();
    const { clock } = now();
    timer = setTimeout(again, clock.soon() && !clock.running() ? SOON_MS : LOOK_MS);
  };
  again();
  return () => clearTimeout(timer);
}
