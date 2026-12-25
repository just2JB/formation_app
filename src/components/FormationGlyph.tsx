import Svg, { Circle } from "react-native-svg";

/** V 대형으로 선 다섯 명 (24 × 24) */
const DOTS = [
  [4.5, 6],
  [19.5, 6],
  [8.2, 12],
  [15.8, 12],
  [12, 18],
];

/** 대형 탭의 그림 */
export function FormationGlyph({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {DOTS.map(([x, y]) => (
        <Circle key={x} cx={x} cy={y} r={2.5} fill={color} />
      ))}
    </Svg>
  );
}
