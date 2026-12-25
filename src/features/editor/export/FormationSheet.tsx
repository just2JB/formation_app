import { memo } from "react";
import { Platform } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { MarkGlyph } from "../stage/MarkGlyph";

type Paint = { fill?: string; stroke?: string; sw?: number };
type SheetItem =
  | ({ t: "rect"; x: number; y: number; w: number; h: number; r?: number; dash?: number[] } & Paint)
  | ({ t: "path"; d: string } & Paint)
  | ({ t: "line"; x1: number; y1: number; x2: number; y2: number } & Paint)
  | ({ t: "circle"; cx: number; cy: number; r: number } & Paint)
  | { t: "text"; text: string; x: number; y: number; size: number; weight: number; fill: string; mid?: boolean; halo?: string }
  | { t: "mark"; mark: { shape: string; size?: number }; x: number; y: number; rot: number; scale: number; color: string };
export type SheetLayout = { width: number; height: number; items: SheetItem[] };

// 웹 빌드의 svg 글자는 기본이 명조라 화면 글꼴을 정해 준다. 앱은 기기 기본 글꼴
const FONT = Platform.OS === "web" ? '-apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' : undefined;
/** 글자 가운데 → 글자 밑줄까지 (canvas textBaseline "middle" 과 같은 자리) */
const BASELINE = 0.35;

function Item({ item }: { item: SheetItem }) {
  switch (item.t) {
    case "rect":
      return (
        <Rect
          x={item.x}
          y={item.y}
          width={item.w}
          height={item.h}
          rx={item.r}
          fill={item.fill ?? "none"}
          stroke={item.stroke}
          strokeWidth={item.sw}
          strokeDasharray={item.dash}
        />
      );
    case "path":
      return <Path d={item.d} fill={item.fill} stroke={item.stroke} strokeWidth={item.sw} />;
    case "line":
      return <Line x1={item.x1} y1={item.y1} x2={item.x2} y2={item.y2} stroke={item.stroke} strokeWidth={item.sw} />;
    case "circle":
      return <Circle cx={item.cx} cy={item.cy} r={item.r} fill={item.fill} stroke={item.stroke} strokeWidth={item.sw} />;
    case "mark":
      return (
        <G transform={`translate(${item.x} ${item.y}) rotate(${item.rot}) scale(${item.scale})`}>
          <MarkGlyph shape={item.mark.shape} size={item.mark.size} color={item.color} />
        </G>
      );
    case "text": {
      const place = {
        x: item.x,
        y: item.y + item.size * BASELINE,
        fontSize: item.size,
        fontWeight: item.weight,
        fontFamily: FONT,
        textAnchor: item.mid ? ("middle" as const) : ("start" as const),
      };
      return (
        <>
          {item.halo ? (
            <SvgText {...place} fill={item.halo} stroke={item.halo} strokeWidth={3} strokeLinejoin="round">
              {item.text}
            </SvgText>
          ) : null}
          <SvgText {...place} fill={item.fill}>
            {item.text}
          </SvgText>
        </>
      );
    }
  }
}

/** 정리표 한 장 (layoutSheet 이 정한 그대로). 미리보기와 저장하는 그림이 같은 것 */
export const FormationSheet = memo(function FormationSheet({
  layout,
  width,
  svgRef,
}: {
  layout: SheetLayout;
  /** 화면에 보이는 폭 */
  width: number;
  svgRef?: React.Ref<Svg>;
}) {
  return (
    <Svg
      ref={svgRef}
      width={width}
      height={(width * layout.height) / layout.width}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
    >
      {layout.items.map((item, i) => (
        <Item key={i} item={item} />
      ))}
    </Svg>
  );
});
