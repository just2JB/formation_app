import { useMemo, useState, type ComponentRef } from "react";
import type { LayoutChangeEvent, View } from "react-native";

/**
 * 칸의 크기 (화면 px). box 를 그 칸(View)에 펼쳐 넣는다.
 * 크기를 알아야 그릴 수 있는 것(무대의 점, 타임라인의 여백)이 한 박자 늦게 나타나지 않도록, 칸이 생기면
 * 화면에 보이기 전에 재고 그다음부터는 onLayout 으로 따라간다.
 */
export function useBoxSize() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const box = useMemo(() => {
    const fit = (w: number, h: number) =>
      setSize((prev) => (Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
    return {
      ref: (view: ComponentRef<typeof View> | null) => {
        if (view) fit(view.offsetWidth, view.offsetHeight);
      },
      onLayout: (e: LayoutChangeEvent) => fit(e.nativeEvent.layout.width, e.nativeEvent.layout.height),
    };
  }, []);
  return { size, box };
}
