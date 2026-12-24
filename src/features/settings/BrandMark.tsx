import Svg, { Circle, Path } from "react-native-svg";
import { MARK_HERE, MARK_PATH } from "@/lib/brand";
import { colors } from "@/lib/theme";

/** 앱 표시: 점선 동선 끝에 댄서 점 */
export function BrandMark({ size = 24, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="8 4 20 28">
      <Path d={MARK_PATH} fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeDasharray="0.1 3.9" />
      <Circle cx={MARK_HERE.x} cy={MARK_HERE.y} r={3} fill={color} />
    </Svg>
  );
}
