import Svg, { Rect } from "react-native-svg";
import { colors } from "@/lib/theme";
import type { VideoSide } from "@/lib/useVideoView";

/** 영상이 놓일 자리 그림: 떠 있는 창 · 위 · 아래 · 왼쪽 · 오른쪽 */
export function VideoLayoutGlyph({ place, size = 16, color = colors.text }: { place: "float" | VideoSide; size?: number; color?: string }) {
  const box = {
    float: { x: 9.5, y: 4.5, width: 5, height: 4 },
    top: { x: 2.5, y: 3.5, width: 13, height: 5 },
    bottom: { x: 2.5, y: 9.5, width: 13, height: 5 },
    left: { x: 2.5, y: 3.5, width: 6, height: 11 },
    right: { x: 9.5, y: 3.5, width: 6, height: 11 },
  }[place];
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18">
      <Rect x={1} y={2} width={16} height={14} rx={3} fill="none" stroke={color} strokeWidth={1.4} />
      <Rect {...box} rx={1.4} fill={color} />
    </Svg>
  );
}
