import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import type { LoopRange } from "@/lib/usePlayback";
import { formatTime } from "@/model/formationModel";
import type { Dancer, Point, StageSpec } from "./Stage";
import { Timeline } from "./Timeline";

type FormationLike = { id: string; name: string; holdMs: number; note?: string; positions: Record<string, Point> };

type TopProps = {
  index: number;
  count: number;
  label: string;
  note: string;
  moving: boolean;
  secondsToNext: number | null;
  onExit: () => void;
};

type BottomProps = {
  stage: StageSpec;
  dancers: Dancer[];
  formations: FormationLike[];
  times: { start: number; arrive: number; end: number }[];
  index: number;
  count: number;
  moving: boolean;
  playing: boolean;
  counting: boolean;
  timeMs: number;
  endMs: number;
  loop?: LoopRange;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onSeek: (ms: number) => void;
  onSelect: (index: number) => void;
};

/** 웹 FocusOverlay.jsx 이식 (무대 전체 보기 위/아래 바) */
export function FocusTopBar({ index, count, label, note, moving, secondsToNext, onExit }: TopProps) {
  return (
    <View style={styles.topWrap}>
      <View style={styles.topBar}>
        <Text style={styles.idx}>
          {index + 1}
          <Text style={styles.idxTotal}> / {count}</Text>
        </Text>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        {moving ? (
          <View style={styles.movingTag}>
            <Text style={styles.movingText}>이동 중</Text>
          </View>
        ) : secondsToNext != null ? (
          <Text style={styles.leftSec}>{secondsToNext}초</Text>
        ) : null}
        <Pressable style={styles.exitBtn} onPress={onExit}>
          <Ionicons name="contract-outline" size={16} color={colors.text} />
        </Pressable>
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

export function FocusBottomBar({
  stage,
  dancers,
  formations,
  times,
  index,
  count,
  moving,
  playing,
  counting,
  timeMs,
  endMs,
  loop,
  onPrev,
  onNext,
  onTogglePlay,
  onSeek,
  onSelect,
}: BottomProps) {
  return (
    <View style={styles.bottomWrap}>
      <Timeline
        stage={stage}
        dancers={dancers}
        formations={formations}
        times={times}
        endMs={endMs}
        timeMs={timeMs}
        playing={playing}
        selectedIndex={index}
        canEdit={false}
        loop={loop}
        onSeek={onSeek}
        onSelect={onSelect}
      />
      <View style={styles.controls}>
        <Pressable
          style={[styles.stepBtn, index === 0 && !moving && { opacity: 0.3 }]}
          disabled={index === 0 && !moving}
          onPress={onPrev}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Pressable style={styles.playBtn} onPress={onTogglePlay}>
          <Ionicons name={playing || counting ? "pause" : "play"} size={22} color={colors.bg} />
        </Pressable>
        <Pressable
          style={[styles.stepBtn, index >= count - 1 && { opacity: 0.3 }]}
          disabled={index >= count - 1}
          onPress={onNext}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
        <Text style={styles.time}>
          {formatTime(timeMs)} <Text style={{ color: colors.textSub }}>/ {formatTime(endMs)}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderColor: colors.surface2,
  },
  topBar: { flexDirection: "row", alignItems: "center", gap: 8 },
  idx: { color: colors.text, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  idxTotal: { color: colors.textSub, fontSize: 12, fontWeight: "500" },
  label: { color: colors.text, fontSize: 16, fontWeight: "700", flex: 1 },
  movingTag: { backgroundColor: colors.surface2, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  movingText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  leftSec: { color: colors.textSub, fontSize: 13, fontVariant: ["tabular-nums"] },
  exitBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { color: colors.textSub, fontSize: 13, lineHeight: 18 },
  bottomWrap: { paddingBottom: 8, gap: 6, backgroundColor: colors.bg },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 16, paddingTop: 4 },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  playBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  time: { color: colors.text, fontSize: 12, fontVariant: ["tabular-nums"], position: "absolute", right: 16 },
});
