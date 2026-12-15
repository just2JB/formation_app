import { useRef, useState } from "react";
import { PanResponder, StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";

type Props = {
  times: { start: number; end: number }[];
  labels: string[];
  endMs: number;
  timeMs: number;
  selectedIndex: number;
  onSeek: (ms: number) => void;
  onSeekEnd?: (ms: number) => void;
};

/** 대형 구간이 이어진 막대 + 재생 위치. 끌어서 옮긴다 */
export function Timeline({ times, labels, endMs, timeMs, selectedIndex, onSeek, onSeekEnd }: Props) {
  const [width, setWidth] = useState(0);
  const ref = useRef({ width, endMs, startX: 0, last: 0 });
  ref.current.width = width;
  ref.current.endMs = endMs;
  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;
  const endRef = useRef(onSeekEnd);
  endRef.current = onSeekEnd;

  const toMs = (x: number) => {
    const { width: w, endMs: e } = ref.current;
    return w > 0 ? Math.min(e, Math.max(0, (x / w) * e)) : 0;
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        ref.current.startX = e.nativeEvent.locationX;
        ref.current.last = toMs(ref.current.startX);
        seekRef.current(ref.current.last);
      },
      onPanResponderMove: (_e, g) => {
        ref.current.last = toMs(ref.current.startX + g.dx);
        seekRef.current(ref.current.last);
      },
      onPanResponderRelease: () => endRef.current?.(ref.current.last),
      onPanResponderTerminate: () => endRef.current?.(ref.current.last),
    }),
  ).current;

  const px = (ms: number) => (endMs > 0 ? (ms / endMs) * width : 0);

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {times.map((t, i) => (
          <View
            key={i}
            style={[
              styles.seg,
              {
                left: px(t.start) + 1,
                width: Math.max(2, px(t.end) - px(t.start) - 2),
                backgroundColor: i === selectedIndex ? colors.surface2 : colors.surface,
                borderColor: i === selectedIndex ? colors.text : colors.border,
              },
            ]}
          >
            {px(t.end) - px(t.start) > 28 ? (
              <Text style={styles.segText} numberOfLines={1}>
                {labels[i]}
              </Text>
            ) : null}
          </View>
        ))}
        <View style={[styles.head, { left: Math.max(0, px(timeMs) - 1) }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 40, marginHorizontal: 16 },
  seg: { position: "absolute", top: 4, bottom: 4, borderRadius: 6, borderWidth: 1, justifyContent: "center", paddingHorizontal: 6 },
  segText: { color: colors.textSub, fontSize: 11 },
  head: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: colors.accent, borderRadius: 1 },
});
