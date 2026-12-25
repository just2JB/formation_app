import { G, Text as SvgText, type TextProps } from "react-native-svg";

/** 무대 좌표(m) 글자. 안드로이드 react-native-svg 는 1 미만 글꼴 크기의 글자 너비를 잘못 재서 가운데 맞춤이 왼쪽으로 밀린다
 *  → 100 배 크기로 그리고 1/100 로 줄인다 (웹 · iOS 에서도 모양은 같다) */
const TEXT_UNIT = 100;
export function StageText({ x, y, fontSize, ...rest }: Omit<TextProps, "x" | "y" | "fontSize"> & { x: number; y: number; fontSize: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${1 / TEXT_UNIT})`}>
      <SvgText x={0} y={0} fontSize={fontSize * TEXT_UNIT} {...rest} />
    </G>
  );
}
