import { Platform } from "react-native";
import type { XY } from "@/model/types";

export type TouchLike = { pageX: number; pageY: number; identifier?: unknown; locationX?: number; locationY?: number };
/** PanResponder 가 주는 이벤트에서 쓰는 것만 (누르고 있는 글쇠는 웹 빌드에서만 온다) */
export type TouchEventLike = TouchLike & {
  touches?: readonly TouchLike[];
  changedTouches?: readonly TouchLike[];
  targetTouches?: readonly TouchLike[];
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
};

const changed = (e: TouchEventLike): readonly TouchLike[] =>
  e.changedTouches && e.changedTouches.length > 0 ? e.changedTouches : [e];

/** 이 뷰를 누른 새 손가락만. iOS 는 같은 순간 다른 뷰에 닿은 손가락도 섞어 주므로 이 뷰에 닿은 것(targetTouches)과 겹치는 것만 */
function pressed(e: TouchEventLike): readonly TouchLike[] {
  const all = changed(e);
  if (Platform.OS !== "ios" || !e.targetTouches || e.targetTouches.length === 0) return all;
  const onMe = new Set(e.targetTouches.map((t) => t.identifier));
  const mine = all.filter((t) => onMe.has(t.identifier));
  return mine.length > 0 ? mine : all;
}

/**
 * 이 뷰에서 시작한 손가락만 센다.
 * RN 은 응답자에게 화면 전체 손가락(touches)을 주므로, 다른 곳에 닿은 손가락 · 쉬고 있는 엄지를 빼야
 * 한 손으로 끄는 중에 다른 손이 버튼을 눌러도 핀치로 바뀌지 않는다.
 */
export function createOwnTouches(size: () => { w: number; h: number }) {
  /** 뷰 왼쪽 위의 화면 자리 */
  let origin: XY = { x: 0, y: 0 };
  const own = new Set<unknown>();

  /** 뷰 안 자리 (px) */
  const at = (t: TouchLike): XY => ({ x: t.pageX - origin.x, y: t.pageY - origin.y });
  const inside = (t: TouchLike) => {
    const p = at(t);
    const { w, h } = size();
    return p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h;
  };

  return {
    at,
    /** 지금 닿아 있는 이 뷰의 손가락 */
    of: (e: TouchEventLike) => (e.touches ?? []).filter((t) => own.has(t.identifier)),
    /** 누름의 시작: 이 누름을 시작한 손가락만 이 뷰의 것이 된다. 첫 손가락을 돌려준다 */
    start(e: TouchEventLike): TouchLike {
      const mine = pressed(e);
      const first = mine[0] ?? e;
      origin = {
        x: first.pageX - (first.locationX ?? e.locationX ?? 0),
        y: first.pageY - (first.locationY ?? e.locationY ?? 0),
      };
      own.clear();
      for (const t of mine) own.add(t.identifier);
      return first;
    },
    /** 더 닿은 손가락 중 뷰 안의 것을 더한다. 더한 게 있으면 true */
    join(e: TouchEventLike) {
      const added = changed(e).filter((t) => !own.has(t.identifier) && inside(t));
      for (const t of added) own.add(t.identifier);
      return added.length > 0;
    },
    /** 떨어진 손가락을 뺀다. 이 뷰의 것이 떨어졌으면 true */
    leave(e: TouchEventLike) {
      let lifted = false;
      for (const t of changed(e)) if (own.delete(t.identifier)) lifted = true;
      return lifted;
    },
    none: () => own.size === 0,
    clear: () => own.clear(),
  };
}

/** 화면에 아직 닿아 있는 손가락이 있나 (다른 뷰의 것까지) */
export const anyTouch = (e: TouchEventLike) => (e.touches?.length ?? 0) > 0;

export const midOf = (a: XY, b: XY): XY => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const distOf = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
