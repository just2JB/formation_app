import { useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { SpotScroll } from "@/features/helper/HelperWindow";

type Props = {
  /** 키보드가 가리는 높이 (닫혀 있으면 0) */
  keyboard: number;
  /** 안에서 옆으로 끄는 동안엔 false */
  scrollEnabled?: boolean;
  /** 내용이 적어도 남는 높이를 다 차지한다 */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** 줄어든 배치가 화면에 반영될 때까지 */
const LAYOUT_MS = 50;
const GAP = 12;

/** 창의 본문. 내용만큼만 커지고 넘치면 스크롤한다. 키보드가 올라와 줄어들면 커서가 있는 칸이 보이게 올린다 */
export function SheetScroll({ keyboard, scrollEnabled, fill = false, style, children }: Props) {
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const bodyRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (keyboard <= 0) return undefined;
    const timer = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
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

  return (
    <View ref={viewRef} collapsable={false} style={fill ? styles.fill : styles.view}>
      <SpotScroll scroll={scrollRef}>
        <ScrollView ref={scrollRef} style={styles.scroll} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled">
          <View ref={bodyRef} collapsable={false} style={style}>
            {children}
          </View>
        </ScrollView>
      </SpotScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  view: { flexShrink: 1 },
  fill: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
