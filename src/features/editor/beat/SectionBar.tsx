import { memo, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { usePan } from "@/lib/hooks/usePan";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Ticker } from "@/model/ticker";
import type { TempoChange } from "@/model/types";

type Props = {
  bpm: number | null;
  tempoChanges: TempoChange[];
  durationMs: number;
  /** 재생 위치. 막대의 머리와 시각만 따라 바뀐다 */
  time: Ticker;
  /** 고른 구간 */
  sec: number;
  onSeek: (ms: number) => void;
  /** 옆으로 끄는 동안 바깥 세로 스크롤을 멈춘다 */
  onLock: (locked: boolean) => void;
};

const inside = (v: number, max: number) => Math.min(max, Math.max(0, v));

/** 92500 → "1:32" */
function clockText(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 구간 막대 = 재생바: 곡 전체를 구간 길이대로 */
export function SectionBar({ bpm, tempoChanges, durationMs, time, sec, onSeek, onLock }: Props) {
  const [width, setWidth] = useState(0);
  const total = Math.max(durationMs || 0, (tempoChanges[tempoChanges.length - 1]?.atMs ?? 0) + 30000, 1);
  const clock = useTicker(time, clockText);
  const headX = useTicker(time, (t) => Math.round(inside(t / total, 1) * width));

  const seekTo = (x: number) => {
    if (width) onSeek(inside(x / width, 1) * total);
  };
  const startX = useRef(0);
  const pan = usePan({
    onPanResponderGrant: (e) => {
      onLock(true);
      startX.current = e.nativeEvent.locationX;
      seekTo(startX.current);
    },
    onPanResponderMove: (_e, g) => seekTo(startX.current + g.dx),
    onPanResponderRelease: () => onLock(false),
    onPanResponderTerminate: () => onLock(false),
  });

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("재생 위치")}
      aria-valuetext={clock}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onSeek(inside(time.get() + (e.nativeEvent.actionName === "increment" ? 5000 : -5000), total))}
    >
      <View style={[styles.bar, WEB_NO_TOUCH]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan}>
        <Sections bpm={bpm} tempoChanges={tempoChanges} total={total} sec={sec} />
        <View style={[styles.head, { left: headX - 1 }]} />
      </View>
      <View style={styles.times}>
        <Text style={styles.time}>{clock}</Text>
        <Text style={styles.time}>{clockText(total)}</Text>
      </View>
    </View>
  );
}

const Sections = memo(function Sections({ bpm, tempoChanges, total, sec }: Pick<Props, "bpm" | "tempoChanges" | "sec"> & { total: number }) {
  if (!bpm) return null;
  const sections = [{ atMs: 0, bpm }, ...tempoChanges];
  return (
    <View style={styles.sections}>
      {sections.map((s, i) => (
        <View
          key={s.atMs}
          style={[
            styles.section,
            { flexGrow: ((sections[i + 1]?.atMs ?? total) - s.atMs) / total },
            i > 0 && styles.sectionNext,
            i % 2 === 1 && styles.sectionAlt,
            sec === i && styles.sectionOn,
          ]}
        >
          <Text style={[styles.text, sec === i && { color: colors.text }]} numberOfLines={1}>
            {sections.length > 1 ? <Text style={styles.no}>{i + 1} </Text> : null}
            {s.bpm}
          </Text>
        </View>
      ))}
    </View>
  );
});

const WEB_NO_TOUCH = Platform.OS === "web" ? ({ touchAction: "none", cursor: "pointer" } as unknown as ViewStyle) : null;

// .fmSecBar
const styles = StyleSheet.create({
  bar: { height: 32, borderRadius: 8, backgroundColor: "rgba(236,236,238,0.06)" },
  sections: { ...StyleSheet.absoluteFill, flexDirection: "row", borderRadius: 8, overflow: "hidden", pointerEvents: "none" },
  section: { flexBasis: 0, justifyContent: "center", paddingLeft: 8, overflow: "hidden", backgroundColor: "rgba(236,236,238,0.06)" },
  sectionNext: { borderLeftWidth: 2, borderLeftColor: colors.tempo },
  sectionAlt: { backgroundColor: "rgba(167,139,250,0.14)" },
  sectionOn: { backgroundColor: "rgba(167,139,250,0.4)" },
  text: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"] },
  no: { color: colors.text, fontWeight: "800" },
  head: { position: "absolute", top: -4, bottom: -4, width: 2, borderRadius: 1, backgroundColor: colors.text, pointerEvents: "none" },
  times: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  time: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"] },
});
