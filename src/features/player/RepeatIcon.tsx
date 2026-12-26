import Svg, { Path } from "react-native-svg";
import { REPEAT } from "@/model/playerQueue";

/** 돌아 나오는 두 화살표. 1곡은 가운데에 1 을 넣고, 안 함은 빗금이 지나갈 데를 비운다 */
const ALL =
  "M17.5 2.5L21 6L17.5 9.5M3.5 11V10A4 4 0 0 1 7.5 6H20.5M6.5 14.5L3 18L6.5 21.5M20.5 13V14A4 4 0 0 1 16.5 18H3.5";
const ONE = `${ALL}M10.9 10.7L12.6 9.6V14.6`;
const OFF =
  "M17.5 2.5L21 6L17.5 9.5M10 6H20.5M3.5 11V10Q3.5 9 4 8.2M6.5 14.5L3 18L6.5 21.5M14 18H3.5M20.5 13V14Q20.5 15 20 15.8M4.5 4.5L19.5 19.5";
/** 구간의 두 끝 사이를 돈다 */
const RANGE =
  "M2 5V19M26 5V19M18.2 4.9L21 7.7L18.2 10.5M7 11.6V11.2A3.5 3.5 0 0 1 10.5 7.7H20.6M9.8 13.5L7 16.3L9.8 19.1M21 12.4V12.8A3.5 3.5 0 0 1 17.5 16.3H7.4";

type Props = { size: number; color: string };

/** 반복 방법(REPEAT)마다 다른 그림 */
export function RepeatIcon({ mode, size, color }: Props & { mode: number }) {
  return <Line d={mode === REPEAT.off ? OFF : mode === REPEAT.one ? ONE : ALL} width={24} size={size} color={color} />;
}

/** 구간 반복 */
export function RangeIcon(props: Props) {
  return <Line d={RANGE} width={28} {...props} />;
}

/** width: 높이가 24 일 때의 폭 */
function Line({ d, width, size, color }: Props & { d: string; width: number }) {
  return (
    <Svg width={(size * width) / 24} height={size} viewBox={`0 0 ${width} 24`}>
      <Path d={d} stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
