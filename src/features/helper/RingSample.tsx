import { memo } from "react";
import Svg, { Path } from "react-native-svg";
import { GOO_START, gooPath, gooStep, gooTrim, hasTrim, type GooLook } from "@/model/goo";
import { TRIM, boxFor } from "./GooRing";

const BOX = { x: 0, y: 0, w: 48, h: 28, r: 14 };
/** 울림의 바깥 선까지 들어가는 칸 */
const VIEW = { w: 72, h: 52 };
/** 다 감싸고 멎은 모양 */
const still = (look: GooLook) =>
  gooStep(GOO_START, { no: 1, job: 1, wave: 0, kind: "wrap", box: boxFor(BOX, look), at: 0, pull: 0, still: true }, 0);

/** 설정에서 고르는 테두리의 견본. 진짜 고리와 같은 계산으로 그린다 */
export const RingSample = memo(function RingSample({ look, color, width }: { look: GooLook; color: string; width: number }) {
  const goo = still(look);
  const pen = TRIM[look];
  return (
    <Svg width={width} height={(width * VIEW.h) / VIEW.w} viewBox={`${-VIEW.w / 2} ${-VIEW.h / 2} ${VIEW.w} ${VIEW.h}`}>
      <Path d={gooPath(goo, look, true)} fill={color} fillRule="evenodd" />
      {hasTrim(look) ? (
        <Path d={gooTrim(goo, look)} stroke={pen?.color ?? color} strokeWidth={pen?.width} strokeOpacity={pen?.opacity} strokeLinecap="round" fill="none" />
      ) : null}
    </Svg>
  );
});
