/**
 * 소리 싱크: 블루투스 이어폰처럼 소리가 화면과 어긋나 들릴 때 맞추는 값.
 *
 * 음악 · 박 소리 · 카운트 소리는 서로 맞은 채로 두고, 화면이 들리는 소리를 따라가게 한다.
 * 그래서 무엇을 듣든 같은 만큼 옮겨지고, 곡이 잘리지도 않는다.
 */

import { t } from "./i18n.js";

/** 옮길 수 있는 만큼 · 한 칸 (ms) */
export const SYNC_MAX_MS = 500;
export const SYNC_STEP_MS = 10;
/** 이보다 오래된 기록은 다시 볼 일이 없다. 소리 장치가 알려 주는 지연(웹)까지 더해 보므로 넉넉히 둔다 */
const KEEP_MS = 1200;

/** 쓸 수 있는 값으로 (못 쓰면 null). + 면 소리를 앞당기고 - 면 늦춘다 */
export function cleanSync(raw) {
  const ms = Math.round(Number(raw) / SYNC_STEP_MS) * SYNC_STEP_MS;
  return Number.isFinite(ms) ? Math.min(SYNC_MAX_MS, Math.max(-SYNC_MAX_MS, ms)) || 0 : null;
}

/** "0초" · "0.15초 빠르게" · "0.05초 느리게" */
export function syncText(ms) {
  const n = (Math.abs(ms) / 1000).toFixed(2);
  if (!ms) return t("{n}초", { n: 0 });
  return ms > 0 ? t("{n}초 빠르게", { n }) : t("{n}초 느리게", { n });
}

/** 타일에 적는 짧은 값: "0초" · "+0.15초" · "−0.05초" */
export function syncMark(ms) {
  return t("{n}초", { n: ms ? `${ms > 0 ? "+" : "−"}${(Math.abs(ms) / 1000).toFixed(2)}` : 0 });
}

/**
 * 재생기가 말한 곡 위치를 적어 두었다가, 그 소리가 들리는 때에 화면에 내준다.
 * 소리가 다른 자리로 건너뛰면(구간 반복) 화면은 그 앞의 소리를 다 들은 다음에 건너간다.
 *
 * run 은 한 번에 이어서 튼 묶음, on 은 소리가 흐르는 중에 적은 것 (틀 준비를 하는 동안은 거짓),
 * tag 는 그 묶음에 붙여 둔 것 (박자로 세는 시작 카운트).
 *
 * @template T
 * @param {() => number} [now]
 */
export function createHeardLine(now = () => performance.now()) {
  /** @typedef {{ wall: number, at: number, run: number, on: boolean, tag: T | null }} Note */
  let run = 0;
  /** @type {Note[]} */
  let notes = [{ wall: 0, at: 0, run, on: false, tag: null }];
  const newest = () => notes[notes.length - 1];
  /** look 이 돌려주는 것 (프레임마다 새로 만들지 않는다) */
  const seen = { at: 0, on: false, tag: /** @type {T | null} */ (null) };

  /** @param {number} at @param {T | null} tag */
  const begin = (at, tag) => {
    run += 1;
    notes.push({ wall: now(), at, run, on: false, tag });
  };

  return {
    /**
     * 사용자가 옮겼다: 화면은 바로 그 자리로 가서 소리가 들리기를 기다린다
     * @param {number} at
     * @param {T | null} [tag]
     */
    start(at, tag) {
      notes = [];
      begin(at, tag ?? null);
    },
    /**
     * 소리가 저절로 건너뛰었다 (구간 반복)
     * @param {number} at
     * @param {T | null} [tag]
     */
    turn(at, tag) {
      begin(at, tag ?? null);
    },
    /**
     * 소리는 지금 여기
     * @param {number} at
     * @param {number} [ago] 지금이 아니라 이만큼 전에 (ms)
     */
    note(at, ago = 0) {
      const wall = Math.max(newest().wall, now() - ago);
      notes.push({ wall, at, run, on: true, tag: newest().tag });
      while (notes.length > 2 && notes[1].wall < wall - KEEP_MS) notes.shift();
    },
    /** 마지막으로 적은 소리 위치 */
    last: () => newest().at,
    /** 지금 나오는 소리에 붙여 둔 것 */
    tag: () => newest().tag,
    /**
     * 지금 화면에 보일 것
     * @param {number} late 재생기의 말보다 이만큼 늦게 들린다 (ms, 일찍 들리면 음수)
     * @param {number} [rate] 배속
     */
    look(late, rate = 1) {
      const wall = now() - late;
      let i = notes.length - 1;
      while (i > 0 && notes[i].wall > wall) i -= 1;
      const a = notes[i];
      const next = notes[i + 1];
      const early = wall < a.wall;
      seen.tag = a.tag;
      seen.on = a.on && !early;
      seen.at = a.at;
      if (early) return seen;
      if (next) {
        // 두 기록 사이는 곧게 잇는다. 틀 준비 중이었거나 다음이 다른 묶음이면 그 자리에서 기다린다
        if (a.on && next.run === a.run) seen.at += ((next.at - a.at) * (wall - a.wall)) / (next.wall - a.wall);
        return seen;
      }
      // 마지막 기록보다 뒤: 흐르던 중이면 같은 빠르기로 간 것으로 본다.
      // 기록이 한참 끊겼으면 다른 앱에 다녀온 것이다. 소리도 그동안 멈춰 있었으니 그 자리에 둔다
      const before = notes[i - 1];
      if (before?.run === a.run && a.at > before.at && wall - a.wall < KEEP_MS) seen.at += (wall - a.wall) * rate;
      return seen;
    },
  };
}
