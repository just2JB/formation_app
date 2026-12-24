import { memo, useMemo } from "react";
import Svg, { Path } from "react-native-svg";
import { fitWave } from "@/model/playerItem";

const BAR = 3;
const GAP = 2;

type Props = {
  /** 저장해 둔 파형 (0~99). 아직 없으면 낮은 점만 */
  wave: number[] | null;
  width: number;
  height: number;
  color: string;
};

/** 소리의 크기를 가운데서 위아래로 벌린 막대들 */
export const WaveBars = memo(function WaveBars({ wave, width, height, color }: Props) {
  const count = Math.max(1, Math.floor((width + GAP) / (BAR + GAP)));
  const path = useMemo(() => {
    const bars = wave ? fitWave(wave, count) : null;
    const left = (width - count * (BAR + GAP) + GAP + BAR) / 2;
    const mid = height / 2;
    let d = "";
    for (let i = 0; i < count; i += 1) {
      // 둥근 끝이 막대 굵기만큼 더 나온다
      const half = Math.max(0.01, ((bars?.[i] ?? 0) * (height - BAR)) / 2);
      d += `M${(left + i * (BAR + GAP)).toFixed(1)} ${(mid - half).toFixed(1)}v${(half * 2).toFixed(2)}`;
    }
    return d;
  }, [count, height, wave, width]);
  return (
    <Svg width={width} height={height}>
      <Path d={path} stroke={color} strokeWidth={BAR} strokeLinecap="round" />
    </Svg>
  );
});
