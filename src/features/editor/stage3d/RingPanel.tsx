import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import { placePanel } from "../stage/placePanel";

type Props = {
  /** 방향 원의 화면 범위 · 3D 화면의 크기. 원이 없으면 null */
  boxOf: () => { box: { x0: number; y0: number; x1: number; y1: number }; host: { w: number; h: number } } | null;
  /** 화면이 새로 그려질 때마다 부를 함수를 여기에 넣어 둔다 */
  followRef: RefObject<(() => void) | null>;
  children: ReactNode;
};

/** 몸 높이 창: 방향 원을 따라다닌다. 화면을 돌리는 동안 이 창만 다시 그린다 */
export function RingPanel({ boxOf, followRef, children }: Props) {
  const sizeRef = useRef<{ w: number; h: number } | null>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const place = useCallback(() => {
    const at = boxOf();
    if (!at || !sizeRef.current) return;
    const next = placePanel(sizeRef.current, at.host, at.box);
    setSpot((cur) => (cur && cur.left === next.left && cur.top === next.top ? cur : next));
  }, [boxOf]);
  useEffect(() => {
    followRef.current = place;
    return () => {
      followRef.current = null;
    };
  }, [followRef, place]);

  return (
    <View style={[styles.panel, spot ?? styles.hidden]}>
      <View
        onLayout={(e) => {
          sizeRef.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
          place();
        }}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: "absolute", zIndex: 4 },
  hidden: { left: 0, top: 0, opacity: 0 },
});
