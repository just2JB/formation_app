import { memo, useEffect, useRef, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import { addSpot, measureNode, ROOT, type Rect } from "@/features/helper/spots";
import { useEvent } from "@/lib/hooks/useEvent";
import type { XY } from "@/model/types";
import { clearBend, hasPath, type Trails } from "./stageLayout";
import { useFrameValue } from "./useStageFrame";

type Props = Trails & {
  /** 저장 좌표를 무대 칸의 px 로 · 1m 의 px */
  toPx: (p: XY) => XY;
  unit: number;
  width: number;
  height: number;
};

/** 동선을 휘는 점이 있는 동안 도우미가 그 하나를 가리킬 수 있게 한다. 점은 그림이라 잴 수 없어 자리를 계산해 준다 */
export const BendSpot = memo(function BendSpot({ toPx, unit, width, height, ...trails }: Props) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const { frames, ghost, nextGhost } = trails;
  const on = useFrameValue(frames, ({ positions }) => hasPath(ghost, positions) || hasPath(positions, nextGhost), false);
  const isSeen = (p: XY) => {
    const { x, y } = toPx(p);
    return x > 0 && x < width && y > 0 && y < height;
  };
  const measure = useEvent((tell: (rect: Rect | null) => void) =>
    measureNode(ref.current, (box) => {
      const bend = box && clearBend(trails, isSeen);
      if (!bend) return tell(null);
      const { x, y } = toPx(bend);
      const r = Math.max(14, 0.3 * unit);
      tell({ x: box.x + x - r, y: box.y + y - r, w: r * 2, h: r * 2 });
    }),
  );
  useEffect(() => (on ? addSpot("bend", { layer: ROOT, deck: "down", measure }) : undefined), [on, measure]);
  return <View ref={ref} collapsable={false} style={StyleSheet.absoluteFill} />;
});
