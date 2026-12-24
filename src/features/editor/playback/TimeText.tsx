import type { ReactNode } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useTicker } from "@/lib/hooks/useTicker";
import { formatTime } from "@/model/formationModel";
import type { Ticker } from "@/model/ticker";

/** 지금 재생 위치 ("0:12.3"). 프레임마다가 아니라 글자가 바뀔 때만 다시 그린다 */
export function TimeText({ time, style, children }: { time: Ticker; style?: StyleProp<TextStyle>; children?: ReactNode }) {
  const text = useTicker(time, formatTime);
  return (
    <Text style={style}>
      {text}
      {children}
    </Text>
  );
}
