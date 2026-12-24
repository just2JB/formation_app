import { useEffect, useRef, type ComponentRef } from "react";
import type { ScrollView, TextInput, View } from "react-native";

/** 줄어든 배치가 화면에 반영될 때까지 */
const LAYOUT_MS = 50;
const GAP = 12;

/**
 * 키보드가 올라와 창의 본문이 줄어들면, 커서가 있는 칸이 보이게 본문을 올린다.
 * view: 본문이 보이는 칸 · scroll: 그 안의 스크롤 · body: 스크롤 안의 내용 · input: 글자 칸
 */
export function useInputInView(keyboard: number) {
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const bodyRef = useRef<ComponentRef<typeof View>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (keyboard <= 0 || !inputRef.current?.isFocused()) return undefined;
    const timer = setTimeout(() => {
      const input = inputRef.current;
      const body = bodyRef.current;
      if (!input || !body) return;
      // 줄어든 본문의 아래 끝과 견준다 (창 높이는 안드로이드에서 시스템 막대를 뺀 값이라 쓰지 않는다)
      viewRef.current?.measureInWindow((_vx, viewTop, _vw, viewH) =>
        input.measureInWindow((_x, top, _w, h) => {
          if (top + h <= viewTop + viewH - 8) return;
          input.measureLayout(body, (_l, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - GAP), animated: true }));
        }),
      );
    }, LAYOUT_MS);
    return () => clearTimeout(timer);
  }, [keyboard]);
  return { viewRef, scrollRef, bodyRef, inputRef };
}
