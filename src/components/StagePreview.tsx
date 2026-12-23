import { memo } from "react";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";
import type { Preview } from "@/model/choreoShelf";

/** 그림 칸의 비율과, 선 굵기 · 점 크기를 정할 때 쓰는 어림 폭 (화면 px) */
export const PREVIEW_ASPECT = 4 / 3;
const BOX_W = 168;
/** 무대 둘레에 두는 자리 (화면 px) */
const PAD = 10;
/** 이만큼도 움직이지 않으면 동선을 그리지 않는다 (m) */
const MOVED = 0.35;
/** 사람이 이보다 많으면 동선이 엉켜 보여 점만 그린다 */
const TRAIL_MAX = 10;

/** 목록 카드의 무대: 첫 대형의 자리와, 다음 대형으로 가는 길(점선) */
export const StagePreview = memo(function StagePreview({ preview }: { preview?: Preview }) {
  const { w, h, dots } = preview ?? { w: 10, h: 8, dots: [] };
  // 무대가 크든 작든, 넓든 깊든 칸 안에 다 들어오게
  const room = 1 - (PAD * 2) / BOX_W;
  const boxW = Math.max(w, h * PREVIEW_ASPECT) / room;
  const boxH = boxW / PREVIEW_ASPECT;
  const left = (w - boxW) / 2;
  const top = (h - boxH) / 2;
  /** 화면 1px 이 무대에서 몇 m 인지 */
  const px = boxW / BOX_W;
  const r = (dots.length > 40 ? 3 : dots.length > 20 ? 4 : 5.5) * px;
  return (
    <Svg width="100%" height="100%" viewBox={`${left} ${top} ${boxW} ${boxH}`}>
      <Rect x={left} y={top} width={boxW} height={boxH} fill={colors.surface} />
      <Line x1={w / 2} y1={top} x2={w / 2} y2={top + boxH} stroke={colors.stageGrid} strokeWidth={px} />
      <Line x1={left} y1={h / 2} x2={left + boxW} y2={h / 2} stroke={colors.stageGrid} strokeWidth={px} />
      {dots.length > TRAIL_MAX
        ? null
        : dots.map(({ x, y, c, to }, i) =>
            to && Math.hypot(to.x - x, to.y - y) > MOVED ? (
              <Line
                key={i}
                x1={x}
                y1={y}
                x2={to.x}
                y2={to.y}
                stroke={c || colors.text}
                strokeOpacity={0.6}
                strokeWidth={1.8 * px}
                strokeLinecap="round"
                strokeDasharray={[0.01, 4.6 * px]}
              />
            ) : null,
          )}
      {dots.map(({ x, y, c }, i) => (
        <Circle key={i} cx={x} cy={y} r={r} fill={c || colors.text} />
      ))}
    </Svg>
  );
});
