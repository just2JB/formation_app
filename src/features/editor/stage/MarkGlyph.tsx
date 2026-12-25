import { Fragment } from "react";
import { Circle, G, Line, Rect } from "react-native-svg";
import { markObject } from "@/model/formationModel";

const S = 0.17;

type Props = {
  shape: string;
  color: string;
  size?: number;
  strokeWidth?: number;
  /** 버튼 아이콘용: 이 크기 안에 들어가게 축소 */
  fit?: number;
};

/**
 * 웹 MarkBar.jsx의 MarkGlyph / ObjectGlyph 그대로 이식.
 * 바닥 테이프(t, x, plus, line, dot)와 사물(cube, stairs, riser, pillar)을 무대 단위(m)로 그린다.
 */
export function MarkGlyph({ shape, color, size = 1, strokeWidth = 0.045, fit = 0 }: Props) {
  const obj = markObject({ shape, size });
  if (obj) {
    const k = fit ? fit / Math.max(obj.w, obj.d) : 1;
    const w = obj.w * k;
    const d = obj.d * k;
    const sw = fit ? strokeWidth : 0.04;
    const fill = fit ? "none" : color;

    if (obj.round) {
      return <Circle r={w / 2} fill={fill} fillOpacity={0.3} stroke={color} strokeWidth={sw} />;
    }

    return (
      <G>
        <Rect
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={d}
          rx={fit ? 0.04 : 0.03}
          fill={obj.steps ? "none" : fill}
          fillOpacity={0.3}
          stroke={color}
          strokeWidth={sw}
        />
        {obj.steps
          ? Array.from({ length: obj.steps }, (_, i) => {
              const y = -d / 2 + (d * i) / obj.steps;
              const shade = (obj.steps - i) / obj.steps;
              return (
                <Fragment key={i}>
                  {fit ? null : (
                    <Rect x={-w / 2} y={y} width={w} height={d / obj.steps} fill={color} fillOpacity={0.45 * shade} />
                  )}
                  {i > 0 ? <Line x1={-w / 2} y1={y} x2={w / 2} y2={y} stroke={color} strokeWidth={sw * 0.8} /> : null}
                </Fragment>
              );
            })
          : null}
        {obj.value === "cube" && !fit ? (
          <>
            <Line x1={-w / 2} y1={-d / 2} x2={w / 2} y2={d / 2} stroke={color} strokeWidth={sw * 0.6} strokeOpacity={0.6} />
            <Line x1={-w / 2} y1={d / 2} x2={w / 2} y2={-d / 2} stroke={color} strokeWidth={sw * 0.6} strokeOpacity={0.6} />
          </>
        ) : null}
      </G>
    );
  }

  if (shape === "dot") return <Circle r={0.07} fill={color} />;
  if (shape === "x") {
    return (
      <G>
        <Line x1={-S} y1={-S} x2={S} y2={S} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
        <Line x1={-S} y1={S} x2={S} y2={-S} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      </G>
    );
  }
  if (shape === "plus") {
    return (
      <G>
        <Line x1={-S} y1={0} x2={S} y2={0} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
        <Line x1={0} y1={-S} x2={0} y2={S} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      </G>
    );
  }
  if (shape === "line") {
    return <Line x1={-S * 1.4} y1={0} x2={S * 1.4} y2={0} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />;
  }
  // T자: 가로 막대가 무대 뒤쪽
  return (
    <G>
      <Line x1={-S} y1={-S} x2={S} y2={-S} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
      <Line x1={0} y1={-S} x2={0} y2={S} stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" />
    </G>
  );
}
