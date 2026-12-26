import Svg, { Circle } from "react-native-svg";
import { MARK_DOTS, MARK_R } from "@/lib/brand";
import { colors } from "@/lib/theme";

/** 앱 표시: 재생 표시(▶)로 선 여섯 사람 */
export function BrandMark({ size = 24, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="7 5 26 26">
      {MARK_DOTS.map(([x, y]) => (
        <Circle key={`${x} ${y}`} cx={x} cy={y} r={MARK_R} fill={color} />
      ))}
    </Svg>
  );
}
