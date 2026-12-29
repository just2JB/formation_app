import { memo, type ReactNode } from "react";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";
import type { HelperFigure } from "./look";

type Props = {
  size: number;
  color: string;
  figure: HelperFigure;
  /** 눈을 감는다 */
  asleep?: boolean;
};

const DARK = colors.surface;
const LIGHT = "#ffffff";
const EYE = { w: 11, h: 19, shut: 4 };
const PUDDING = "M9 95C4 95 1 91 2 85C7 40 20 9 50 9S93 40 98 85C99 91 96 95 91 95Z";

/** eye: 두 눈의 가운데 x · y, 가운데에서 눈까지 (그림 크기는 100) */
type Art = { eye: [number, number, number]; eyeColor?: string; draw: (color: string) => ReactNode };
const ART: Record<HelperFigure, Art> = {
  pudding: { eye: [50, 54, 11], draw: (color) => <Path d={PUDDING} fill={color} /> },
  phones: {
    eye: [50, 57, 11],
    draw: (color) => (
      <G>
        <Path d={PUDDING} fill={color} />
        <Path d="M14 58C12 22 28 6 50 6S88 22 86 58" fill="none" stroke={LIGHT} strokeWidth={8} />
        <Rect x={3} y={46} width={19} height={32} rx={9} fill={LIGHT} />
        <Rect x={78} y={46} width={19} height={32} rx={9} fill={LIGHT} />
      </G>
    ),
  },
  bottle: {
    eye: [50, 66, 11],
    draw: (color) => (
      <G>
        <Rect x={34} y={2} width={32} height={15} rx={5} fill={LIGHT} />
        <Rect x={40} y={15} width={20} height={10} fill={color} />
        <Rect x={22} y={22} width={56} height={75} rx={17} fill={color} />
        <Path d="M29 40a10 10 0 0 1 10-11h22a10 10 0 0 1 10 11v3q-10.500 6-21 0t-21 0z" fill={DARK} opacity={0.28} />
      </G>
    ),
  },
  shoe: {
    eye: [31, 57, 10],
    draw: (color) => (
      <G>
        <Path d="M20 10H47Q53 10 54 17L56 32Q58 44 72 48Q95 54 96 73V82H10V20Q10 10 20 10Z" fill={color} />
        <Path d="M74 82Q74 63 88 56Q96 63 96 73V82Z" fill={LIGHT} />
        <Rect x={3} y={80} width={96} height={15} rx={7.5} fill={LIGHT} />
        <Path d="M46 22L58 20M48 33L61 30M53 43L66 38" stroke={LIGHT} strokeWidth={5.5} strokeLinecap="round" fill="none" />
      </G>
    ),
  },
  speaker: {
    eye: [50, 26, 12],
    draw: (color) => (
      <G>
        <Rect x={15} y={3} width={70} height={94} rx={17} fill={color} />
        <Circle cx={50} cy={66} r={22} fill={DARK} />
        <Circle cx={50} cy={66} r={14} fill={color} />
        <Circle cx={50} cy={66} r={5.5} fill={DARK} />
      </G>
    ),
  },
  tape: {
    eye: [50, 50, 9],
    eyeColor: LIGHT,
    draw: (color) => (
      <G>
        <Path d="M50 84H98V95H50Z" fill={color} />
        <Circle cx={50} cy={50} r={45} fill={color} />
        <Circle cx={50} cy={50} r={35} fill="none" stroke={DARK} strokeOpacity={0.22} strokeWidth={2.5} />
        <Circle cx={50} cy={50} r={26} fill={DARK} />
      </G>
    ),
  },
  mirror: {
    eye: [50, 55, 11],
    draw: (color) => (
      <G>
        <Path d="M25 86L18 97M75 86L82 97" stroke={color} strokeWidth={8} strokeLinecap="round" fill="none" />
        <Path d="M15 82V38A35 35 0 0 1 85 38V82Q85 91 76 91H24Q15 91 15 82Z" fill={color} />
        <Path d="M25 77V38A25 25 0 0 1 75 38V77Q75 81 71 81H29Q25 81 25 77Z" fill="#dfe8ee" />
        <Path d="M36 38L49 25M42 41L58 25" stroke={LIGHT} strokeWidth={4.5} strokeLinecap="round" fill="none" />
      </G>
    ),
  },
};

/** 도우미의 몸과 눈. 움직임은 이것을 담은 뷰를 눌러서 만든다 */
export const JellyBody = memo(function JellyBody({ size, color, figure, asleep = false }: Props) {
  const { eye, eyeColor = DARK, draw } = ART[figure];
  const [x, y, gap] = eye;
  const h = asleep ? EYE.shut : EYE.h;
  const one = (side: number) => (
    <Rect x={x + side * gap - EYE.w / 2} y={y - h / 2} width={EYE.w} height={h} rx={Math.min(EYE.w, h) / 2} fill={eyeColor} />
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {draw(color)}
      {one(-1)}
      {one(1)}
    </Svg>
  );
});
