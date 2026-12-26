import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Animated, type GestureResponderEvent, type View } from "react-native";
import { buzz } from "@/lib/buzz";
import { useEvent } from "@/lib/hooks/useEvent";
import { usePan } from "@/lib/hooks/usePan";
import type { PlayerItem } from "@/lib/storage/playerShelf";

/** 이만큼 움직여야 옮기는 것으로 본다 (px) */
const DRAG_PX = 8;
/** 목록의 위아래 끝에서 이 안에 들고 있으면 목록이 따라 움직인다 (px) */
const EDGE = 64;
/** 목록을 움직이는 간격 (ms) 과 한 번에 움직이는 가장 큰 양 (px) */
const SCROLL_MS = 32;
const SCROLL_PX = 24;
/** 끝에 이만큼 머물러야 움직인다: 아래에 놓으러 지나갈 때는 그대로 있는다 (ms) */
const WAIT_MS = 300;

type Options = {
  /** 목록 칸의 이 점에 놓을 수 있는 곳의 이름 (없으면 null) */
  spotAt: (x: number, y: number) => string | null;
  /** 아래에 덮인 곳을 뺀 목록 칸의 높이 */
  floor: number;
  scrollBy: (px: number) => void;
  /** 들었다가 그대로 놓았다. x · y: 화면에서의 자리 */
  onMenu: (item: PlayerItem, x: number, y: number) => void;
  onDrop: (item: PlayerItem, spot: string) => void;
};

/** 끝에 가까울수록 빠르게 (위로는 음수). 끝이 아니면 0 */
function scrollStep(y: number, floor: number) {
  const up = Math.min(1, Math.max(0, (EDGE - y) / EDGE));
  const down = y > floor ? 0 : Math.min(1, Math.max(0, (y - floor + EDGE) / EDGE));
  return Math.round((down - up) * SCROLL_PX);
}

/**
 * 파일 카드 옮기기: 꾹 누르면 카드가 들리고(lift), 끌어다 놓으면 onDrop. 들었다가 그대로 놓으면 메뉴.
 * @returns held: 든 파일 · over: 놓으면 들어갈 곳 · pos: 손가락의 자리 (목록 칸 기준) · box: 목록 칸에 단다
 */
export function useCardDrag({ spotAt, floor, scrollBy, onMenu, onDrop }: Options) {
  const [held, setHeld] = useState<PlayerItem | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [pos] = useState(() => new Animated.ValueXY());
  const lifted = useRef<{ item: PlayerItem; fromX: number; fromY: number; x: number; y: number; dragged: boolean } | null>(null);
  const view = useRef<ComponentRef<typeof View>>(null);
  /** 화면에서 목록 칸의 왼쪽 위 */
  const corner = useRef({ x: 0, y: 0 });
  /** 목록의 끝에 머문 시간 (ms) */
  const stayed = useRef(0);

  const lift = useCallback(
    (item: PlayerItem, pageX: number, pageY: number) => {
      const at = { item, fromX: pageX, fromY: pageY, x: 0, y: 0, dragged: false };
      lifted.current = at;
      view.current?.measure((_x, _y, _width, _height, left, top) => {
        // 재는 사이에 손을 뗐으면 들지 않는다
        if (lifted.current !== at) return;
        corner.current = { x: left, y: top };
        at.x = pageX - left;
        at.y = pageY - top;
        pos.setValue({ x: at.x, y: at.y });
        setHeld(item);
      });
      buzz();
    },
    [pos],
  );
  const putDown = () => {
    lifted.current = null;
    setHeld(null);
    setOver(null);
  };
  const move = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const at = lifted.current;
    if (!at) return;
    if (Math.hypot(pageX - at.fromX, pageY - at.fromY) > DRAG_PX) at.dragged = true;
    if (!at.dragged) return;
    at.x = pageX - corner.current.x;
    at.y = pageY - corner.current.y;
    pos.setValue({ x: at.x, y: at.y });
    setOver(spotAt(at.x, at.y));
  };
  const drop = () => {
    const at = lifted.current;
    if (!at) return;
    putDown();
    const spot = at.dragged ? spotAt(at.x, at.y) : null;
    if (!at.dragged) onMenu(at.item, at.fromX, at.fromY);
    else if (spot != null) onDrop(at.item, spot);
  };

  // 목록이 길면 폴더가 화면 밖에 있다
  const follow = useEvent(() => {
    const at = lifted.current;
    const step = at?.dragged ? scrollStep(at.y, floor) : 0;
    stayed.current = Math.abs(step) < 2 ? 0 : stayed.current + SCROLL_MS;
    if (!at || stayed.current < WAIT_MS) return;
    scrollBy(step);
    setOver(spotAt(at.x, at.y));
  });
  const holding = held != null;
  useEffect(() => {
    if (!holding) return undefined;
    const timer = setInterval(follow, SCROLL_MS);
    return () => clearInterval(timer);
  }, [follow, holding]);

  const pan = usePan({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: () => lifted.current != null,
    onMoveShouldSetPanResponderCapture: () => lifted.current != null,
    onPanResponderMove: move,
    onPanResponderRelease: drop,
    onPanResponderTerminate: putDown,
  });
  // 움직이지 않고 떼면 위의 끌기는 시작한 적이 없다
  const onTouchEnd = () => {
    if (lifted.current && !lifted.current.dragged) drop();
  };

  return { held, over, pos, lift, box: { ref: view, ...pan, onTouchEnd, onTouchCancel: putDown } };
}
