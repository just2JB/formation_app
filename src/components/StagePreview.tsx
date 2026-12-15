import Svg, { Circle, Line, Rect } from "react-native-svg";
import type { Preview } from "@/api/choreography";
import { colors } from "@/lib/theme";

/** 목록 카드: 첫 대형의 무대와 점만 */
export function StagePreview({ preview, size = 64 }: { preview?: Preview; size?: number }) {
  if (!preview) {
    return <Svg width={size} height={size * 0.8} />;
  }
  const { w, h, dots } = preview;
  const r = Math.max(0.18, Math.min(w, h) * 0.045);
  return (
    <Svg width={size} height={size * 0.8} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
      <Rect x={0} y={0} width={w} height={h} rx={Math.min(w, h) * 0.04} fill={colors.stage} />
      <Line x1={w / 2} y1={0} x2={w / 2} y2={h} stroke={colors.stageLine} strokeWidth={0.05} />
      {dots.map((d, i) => (
        <Circle key={i} cx={d.x} cy={d.y} r={r} fill={d.c || colors.text} />
      ))}
    </Svg>
  );
}
