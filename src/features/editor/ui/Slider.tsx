import { useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "@/lib/theme";

type Props = {
  value: number;
  onChange: (next: number) => void;
  /** 손을 뗐을 때 (끈 값을 확정할 때 쓴다) */
  onEnd?: () => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  style?: StyleProp<ViewStyle>;
};

const THUMB = 16;

/** 웹 <input type="range"> 자리: 누른 곳으로 바로 옮기고, 그대로 끌 수 있다 */
export function Slider({ value, onChange, onEnd, min = 0, max = 1, step = 0.05, label, style }: Props) {
  const [width, setWidth] = useState(0);
  const snap = (raw: number) => {
    const stepped = min + Math.round((raw - min) / step) * step;
    return Math.round(Math.min(max, Math.max(min, stepped)) * 100) / 100;
  };
  const move = (x: number) => {
    const span = width - THUMB;
    if (span <= 0) return;
    const next = snap(min + ((x - THUMB / 2) / span) * (max - min));
    if (next !== value) onChange(next);
  };
  const moveRef = useRef(move);
  moveRef.current = move;
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const startX = useRef(0);
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.locationX;
        moveRef.current(startX.current);
      },
      onPanResponderMove: (_e, g) => moveRef.current(startX.current + g.dx),
      onPanResponderRelease: () => endRef.current?.(),
      onPanResponderTerminate: () => endRef.current?.(),
    }),
  );
  const at = ((value - min) / (max - min)) * Math.max(0, width - THUMB);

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
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        onChange(snap(value + (e.nativeEvent.actionName === "increment" ? step : -step)));
        // 바뀐 값이 반영된 뒤에
        setTimeout(() => endRef.current?.(), 0);
      }}
      {...pan.panHandlers}
    >
      {/* 누른 자리(locationX)를 이 칸 기준으로 받으려고 안쪽은 누름을 받지 않는다 */}
      <View style={[styles.track, styles.pass]} />
      <View style={[styles.fill, styles.pass, { width: at + THUMB / 2 }]} />
      <View style={[styles.thumb, styles.pass, { left: at }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 30, justifyContent: "center" },
  pass: { pointerEvents: "none" },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(236,236,238,0.2)" },
  fill: { position: "absolute", left: 0, height: 6, borderRadius: 3, backgroundColor: colors.text },
  thumb: { position: "absolute", width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.text },
});
