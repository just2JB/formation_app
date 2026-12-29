import { useId, type ComponentRef, type ReactNode, type RefObject, useMemo } from "react";
import { StyleSheet, View, type GestureResponderEvent, type ScrollView } from "react-native";
import { noteTouch } from "./helper";
import { HelperLayer } from "./HelperLayer";
import { LayerContext, ScrollContext, scrollerOf } from "./spots";

/** 젤리가 누름을 엿듣는다. 누름은 그대로 아래로 간다 */
export const watchTouch = (e: GestureResponderEvent) => {
  noteTouch(e.nativeEvent.pageX, e.nativeEvent.pageY);
  return false;
};

/** 따로 뜨는 창(Modal)의 내용을 감싼다: 젤리가 이 창 안의 버튼도 가리킬 수 있다 */
export function HelperWindow({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <LayerContext value={id}>
      <View style={styles.fill} onStartShouldSetResponderCapture={watchTouch}>
        {children}
        <HelperLayer id={id} />
      </View>
    </LayerContext>
  );
}

type ScrollProps = { scroll: RefObject<ComponentRef<typeof ScrollView> | null>; across?: boolean; children: ReactNode };

/** ScrollView 의 내용을 감싼다: 가려진 버튼을 가리킬 때 보이는 데까지 스크롤한다 */
export function SpotScroll({ scroll, across = false, children }: ScrollProps) {
  const value = useMemo(() => scrollerOf(scroll, across), [scroll, across]);
  return <ScrollContext value={value}>{children}</ScrollContext>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
