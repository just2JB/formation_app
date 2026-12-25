import { G, Circle, Line } from "react-native-svg";
import type { XY } from "@/model/types";
import { viewDirOf } from "./geometry";

type Props = {
  /** 원의 가운데 · 반지름 (화면 방향, m) */
  center: XY;
  radius: number;
  /** 고른 사람들의 공통 방향. 서로 다르면 null */
  facing: number | null;
  /** 원을 잡고 있는 손가락 */
  finger: XY | null;
  flipX: boolean;
  flipped: boolean;
};

/** 3D 설정 방향 원: 돌려서 45° 단위 방향 (웹 .fmFacingRing 그대로, 사람 위에) */
export function FacingRingView({ center: cv, radius, facing, finger, flipX, flipped }: Props) {
  const viewDir = (deg: number) => viewDirOf(deg, flipX, flipped);
  const dir = viewDir(facing ?? 0);
  const hx = cv.x + dir.x * radius;
  const hy = cv.y + dir.y * radius;
  const active = Boolean(finger);
  return (
    <G>
      <Circle
        cx={cv.x}
        cy={cv.y}
        r={radius}
        fill="none"
        stroke="#fff"
        strokeWidth={active ? 0.07 : 0.04}
        strokeOpacity={active ? 1 : 0.85}
      />
      {finger ? (
        <>
          <Line
            x1={cv.x}
            y1={cv.y}
            x2={finger.x}
            y2={finger.y}
            stroke="#fff"
            strokeWidth={0.04}
            strokeDasharray="0.12 0.08"
          />
          <Circle
            cx={finger.x}
            cy={finger.y}
            r={0.13}
            fill="#fff"
            fillOpacity={0.35}
            stroke="#fff"
            strokeWidth={0.03}
          />
        </>
      ) : null}
      {Array.from({ length: 8 }, (_, k) => {
        const t = viewDir(k * 45);
        return (
          <Circle
            key={k}
            cx={cv.x + t.x * radius}
            cy={cv.y + t.y * radius}
            r={0.06}
            fill="#fff"
            fillOpacity={0.6}
          />
        );
      })}
      <Line x1={cv.x} y1={cv.y} x2={hx} y2={hy} stroke="#fff" strokeWidth={0.03} strokeOpacity={0.6} />
      <Circle
        cx={hx}
        cy={hy}
        r={active ? 0.24 : 0.17}
        fill="#fff"
        fillOpacity={facing == null ? 0.5 : 1}
      />
    </G>
  );
}
