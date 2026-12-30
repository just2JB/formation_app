import { useRef, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { usePan } from "@/lib/hooks/usePan";
import { colors } from "@/lib/theme";

type Props = {
  value: number;
  onChange: (next: number) => void;
  /** 손을 뗐을 때 (끈 값을 확정할 때 쓴다) */
  onEnd?: () => void;
  min?: number;
  max?: number;
  step?: number;
  /** 가운데 기준값: 여기서부터 채우고, 가까이 끌면 붙는다 */
  center?: number;
  label: string;
  /** 읽어 줄 값 (없으면 백분율) */
  valueText?: string;
  style?: StyleProp<ViewStyle>;
};

const THUMB = 16;
/** 가운데 기준값에 붙는 거리 (전체 길이에서) */
const STICKY = 0.02;

/** 웹 <input type="range"> 자리: 누른 곳으로 바로 옮기고, 그대로 끌 수 있다 */
export function Slider({ value, onChange, onEnd, min = 0, max = 1, step = 0.05, center, label, valueText, style }: Props) {
  const [width, setWidth] = useState(0);
  const snap = (raw: number) => {
    const stepped = min + Math.round((raw - min) / step) * step;
    return Math.round(Math.min(max, Math.max(min, stepped)) * 100) / 100;
  };
  /** 이번 누름에서 마지막으로 알린 값. value 는 다음 그리기에 바뀌어, 빠르게 되돌아오면 알리지 않고 지나간다 */
  const sentRef = useRef(value);
  const move = (x: number) => {
    const span = width - THUMB;
    if (span <= 0) return;
    const raw = min + ((x - THUMB / 2) / span) * (max - min);
    const next = center != null && Math.abs(raw - center) < (max - min) * STICKY ? center : snap(raw);
    if (next === value && next === sentRef.current) return;
    sentRef.current = next;
    onChange(next);
  };
  const end = useEvent(() => onEnd?.());
  const startX = useRef(0);
  const pan = usePan({
    onPanResponderGrant: (e) => {
      startX.current = e.nativeEvent.locationX;
      sentRef.current = value;
      move(startX.current);
    },
    onPanResponderMove: (_e, g) => move(startX.current + g.dx),
    onPanResponderRelease: end,
    onPanResponderTerminate: end,
  });
  const place = (v: number) => ((v - min) / (max - min)) * Math.max(0, width - THUMB);
  const at = place(value);
  const from = center == null ? 0 : place(center) + THUMB / 2;
  const to = at + THUMB / 2;

  return (
    <View
      style={[styles.box, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(((value - min) / (max - min)) * 100)}
      aria-valuetext={valueText}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        onChange(snap(value + (e.nativeEvent.actionName === "increment" ? step : -step)));
        // 바뀐 값이 반영된 뒤에
        setTimeout(end, 0);
      }}
      {...pan}
    >
      {/* 누른 자리(locationX)를 이 칸 기준으로 받으려고 안쪽은 누름을 받지 않는다 */}
      <View style={[styles.track, styles.pass]} />
      {center == null ? null : <View style={[styles.notch, styles.pass, { left: from - 1 }]} />}
      <View style={[styles.fill, styles.pass, { left: Math.min(from, to), width: Math.abs(to - from) }]} />
      <View style={[styles.thumb, styles.pass, { left: at }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 30, justifyContent: "center" },
  pass: { pointerEvents: "none" },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(236,236,238,0.2)" },
  notch: { position: "absolute", width: 2, height: 14, borderRadius: 1, backgroundColor: "rgba(236,236,238,0.4)" },
  fill: { position: "absolute", height: 6, borderRadius: 3, backgroundColor: colors.text },
  thumb: { position: "absolute", width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.text },
});
