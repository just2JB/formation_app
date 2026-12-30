import { createContext, useContext, useMemo, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, Platform, type ScrollView, type View } from "react-native";
import type { SpotName } from "@/model/helperTopics";

export type Rect = { x: number; y: number; w: number; h: number };
type Node = ComponentRef<typeof View>;
type Tell = (rect: Rect | null) => void;

/** 젤리만 쓰는 자리: 앉아 있는 곳 · 물어보는 창에서 앉는 곳 · 무대 위의 사람 · 끌기 시작할 곳과 끝낼 곳 */
export type Spot = SpotName | "seat-home" | "seat-player" | "seat-settings" | "seat-editor" | "seat-practice" | "ask" | "dancer-0" | "dancer-on" | "coach-from" | "coach-to";

/** 폰 가로에서 떠 있는 타임라인: 내려야 · 올려야 보이는 자리인지 */
export type Deck = "down" | "up" | null;

type Entry = {
  /** 어느 창에 있는지 (ROOT 는 앱 화면) */
  layer: string;
  measure: (tell: Tell) => void;
  /** 스크롤 안에 있으면 보이는 데까지 옮긴다 */
  reveal?: () => void;
  /** 이 안에 들어와야 보인다. 없으면 화면 */
  frame?: (tell: Tell) => void;
  /** 이 안을 누르는 것은 안내를 따르는 것이다 (사람을 고르는 무대) */
  room?: (tell: Tell) => void;
  /** 화면을 읽어 주는 기능의 초점을 옮긴다 */
  focus?: () => void;
  deck?: Deck;
};

/** 앱 화면. 따로 뜨는 창(Modal)은 제 층에 그려야 그 위에 보인다 */
export const ROOT = "root";
export const LayerContext = createContext(ROOT);

export const DeckContext = createContext<Deck>(null);

export type Scroller = {
  /** 보이는 칸 */
  frame: (tell: Tell) => void;
  /** 이것이 보이게 옮긴다 */
  show: (node: Node) => void;
};
/** 자리를 품은 스크롤 */
export const ScrollContext = createContext<Scroller | null>(null);

const spots = new Map<Spot, Entry[]>();
const listeners = new Set<(name: Spot) => void>();

export function subscribeSpots(tell: (name: Spot) => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

/** 화면에 있는 동안 등록해 둔다. 같은 이름이 여럿이면 나중 것 */
export function addSpot(name: Spot, entry: Entry) {
  spots.set(name, [...(spots.get(name) ?? []), entry]);
  listeners.forEach((tell) => tell(name));
  return () => {
    spots.set(
      name,
      (spots.get(name) ?? []).filter((one) => one !== entry),
    );
    listeners.forEach((tell) => tell(name));
  };
}

export const spotOf = (name: Spot): Entry | undefined => spots.get(name)?.at(-1);

/** 뷰의 자리. 누른 자리(pageX · pageY)와 같은 좌표다 */
export function measureNode(node: Node | null, tell: Tell) {
  const found = (x: number, y: number, w: number, h: number) => tell(w > 0 && h > 0 ? { x, y, w, h } : null);
  if (!node) tell(null);
  // react-native-web 의 measure 는 옮기고 늘린 것(transform)을 빼고 잰다
  else if (Platform.OS === "web") node.measureInWindow(found);
  else node.measure((_x, _y, w, h, x, y) => found(x, y, w, h));
}

/** ScrollView 하나. 스크롤 가운데로 옮긴다 */
export function scrollerOf(ref: RefObject<ComponentRef<typeof ScrollView> | null>, across: boolean): Scroller {
  const frame = (tell: Tell) => measureNode(ref.current as unknown as Node | null, tell);
  return {
    frame,
    show: (node) => {
      const inner = ref.current?.getInnerViewRef() as Node | null | undefined;
      if (!inner) return;
      frame((view) => {
        if (!view) return;
        node.measureLayout(inner, (x, y, w, h) => {
          const to = across ? x - (view.w - w) / 2 : y - (view.h - h) / 2;
          ref.current?.scrollTo({ [across ? "x" : "y"]: Math.max(0, to), animated: true });
        });
      });
    },
  };
}

/** 화면을 읽어 주는 자리를 이리 옮긴다. 안드로이드는 버튼을 품은 틀을 건너뛰므로 그 안의 첫 버튼까지 차례로 알린다 */
function readFrom(node: Node) {
  let one: Node | null = node;
  for (let depth = 0; one && depth < 5; depth += 1) {
    AccessibilityInfo.sendAccessibilityEvent(one, "focus");
    one = Platform.OS === "android" ? (one.firstElementChild as Node | null) : null;
  }
}

type Around = { layer: string; scroller: Scroller | null; deck: Deck; bring?: () => void };
function spotRef(name: Spot | null, { layer, scroller, deck, bring }: Around) {
  let leave: (() => void) | null = null;
  return (node: Node | null) => {
    leave?.();
    leave = null;
    if (!node || !name) return;
    leave = addSpot(name, {
      layer,
      measure: (tell) => measureNode(node, tell),
      reveal: bring ?? (scroller ? () => scroller.show(node) : undefined),
      frame: bring ? undefined : scroller?.frame,
      focus: () => readFrom(node),
      deck,
    });
  };
}

/**
 * 젤리가 가리킬 수 있는 자리로 만든다. 돌려준 것을 그 버튼의 ref 로 준다 (이름이 없으면 등록하지 않는다).
 * bring: 화면 밖에 있을 때 보이게 하는 일 (늘 같은 함수). 없으면 품은 스크롤을 옮긴다
 */
export function useSpot(name: Spot | null, bring?: () => void) {
  const layer = useContext(LayerContext);
  const scroller = useContext(ScrollContext);
  const deck = useContext(DeckContext);
  return useMemo(() => spotRef(name, { layer, scroller, deck, bring }), [name, layer, scroller, deck, bring]);
}
