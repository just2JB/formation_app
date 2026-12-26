import { memo, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";
import { formatTime, gridCount, gridIndexAt, gridTime } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { LoopRange } from "@/model/loop";
import type { TempoChange, TempoGrid } from "@/model/types";

export type TempoMark = Pick<TempoChange, "atMs" | "bpm">;

const TICK_STEPS_SEC = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
/** 작은 눈금 · 시간 글자 · 박자 눈금 사이의 가장 좁은 틈 (px) */
const TICK_GAP_PX = 8;
const LABEL_GAP_PX = 56;
const BEAT_GAP_PX = 6;
/** 박자 눈금을 찾는 횟수의 한계 (잘못된 박자표로 끝없이 돌지 않게) */
const BEAT_SCAN_MAX = 12000;

type TicksProps = { lengthMs: number; pxPerMs: number };

/** 시간 눈금. 확대 정도에 맞춰 간격을 고른다 */
const TimeTicks = memo(function TimeTicks({ lengthMs, pxPerMs }: TicksProps) {
  const pxPerSec = 1000 * pxPerMs;
  const minorSec = TICK_STEPS_SEC.find((s) => s * pxPerSec >= TICK_GAP_PX) ?? 60;
  // 시간 글자는 작은 눈금이 있는 자리에만
  const onMinor = (s: number) => Number.isInteger(Math.round((s / minorSec) * 1e6) / 1e6);
  const labelSec = TICK_STEPS_SEC.find((s) => s * pxPerSec >= LABEL_GAP_PX && onMinor(s)) ?? 300;
  const labelMs = Math.round(labelSec * 1000);
  return Array.from({ length: Math.floor(lengthMs / (minorSec * 1000)) + 1 }, (_, i) => {
    const ms = Math.round(i * minorSec * 1000);
    const major = ms % labelMs === 0;
    return (
      <View key={ms} style={[styles.tick, major && styles.tickMajor, { left: ms * pxPerMs }]}>
        {major ? (
          <Text style={styles.tickText} numberOfLines={1}>
            {formatTime(ms).replace(/\.0$/, "")}
          </Text>
        ) : null}
      </View>
    );
  });
});

/** 박자 눈금: 1박은 길게, 5박은 짧게. 빽빽하면 5박부터 숨긴다 */
const BeatTicks = memo(function BeatTicks({ grid, lengthMs, pxPerMs }: TicksProps & { grid: TempoGrid }) {
  const ticks = useMemo(() => {
    const beatPx = Math.min(...grid.map((s) => s.len)) * pxPerMs;
    const shown = [1, 5].filter((beat) => (beat === 5 ? 4 : 8) * beatPx >= BEAT_GAP_PX);
    const out: { key: number; left: number; one: boolean }[] = [];
    if (shown.length === 0) return out;
    const first = Math.max(0, gridIndexAt(0, grid));
    for (let i = first; i < first + BEAT_SCAN_MAX; i += 1) {
      const ms = gridTime(i, grid);
      if (ms > lengthMs) break;
      const { beat } = gridCount(i, grid) as { beat: number };
      if (ms >= 0 && shown.includes(beat)) out.push({ key: i, left: ms * pxPerMs, one: beat === 1 });
    }
    return out;
  }, [grid, lengthMs, pxPerMs]);
  return ticks.map((t) => <View key={t.key} style={[styles.beat, t.one && styles.beatOne, { left: t.left }]} />);
});

type Props = TicksProps & {
  loop: LoopRange;
  tempoMarks: TempoMark[];
  beatGrid: TempoGrid | null;
  onSeek: (ms: number) => void;
};

/** 카드 위 눈금 줄: 시간 · 박자 눈금, 반복 구간, 템포가 바뀌는 자리 (누르면 그리로) */
export const TimelineRuler = memo(function TimelineRuler({ lengthMs, pxPerMs, loop, tempoMarks, beatGrid, onSeek }: Props) {
  const { start, end } = loop;
  const loopAt = start ?? end;
  return (
    <View style={styles.ruler}>
      {loopAt != null ? (
        <View
          style={[
            styles.loop,
            loop.on && styles.loopOn,
            { left: loopAt * pxPerMs, width: start != null && end != null ? Math.max(3, (end - start) * pxPerMs) : 3 },
          ]}
        />
      ) : null}
      <TimeTicks lengthMs={lengthMs} pxPerMs={pxPerMs} />
      {beatGrid && beatGrid.length > 0 ? <BeatTicks grid={beatGrid} lengthMs={lengthMs} pxPerMs={pxPerMs} /> : null}
      {tempoMarks.map((mark, i) => (
        <Pressable
          key={mark.atMs}
          style={({ pressed }) => [styles.tempo, { left: mark.atMs * pxPerMs }, pressed && styles.tempoPressed]}
          hitSlop={6}
          onPress={() => onSeek(mark.atMs)}
          accessibilityRole="button"
          accessibilityLabel={t("템포 구간 {n}, {bpm} BPM 으로 이동", { n: i + 2, bpm: mark.bpm })}
        >
          <Text style={styles.tempoText}>{mark.bpm}</Text>
        </Pressable>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  ruler: { position: "relative", height: 24, marginBottom: 2 },
  tick: { position: "absolute", bottom: 0, width: 1, height: 4, backgroundColor: "rgba(236,236,238,0.18)" },
  tickMajor: { height: 7, backgroundColor: "rgba(236,236,238,0.35)" },
  // 너비를 정해 둔다: 안드로이드는 1px 눈금 칸 너비에 맞춰 글자를 접어 버린다
  tickText: {
    position: "absolute",
    left: 4,
    bottom: 8,
    width: 48,
    maxWidth: 48, // 웹 빌드: 한 줄 글자는 너비가 부모(1px)를 못 넘게 잡혀서 풀어 준다
    color: colors.textSub,
    fontSize: 10,
    fontVariant: ["tabular-nums"],
  },
  beat: { position: "absolute", bottom: 0, width: 1, height: 5, backgroundColor: "rgba(22,163,74,0.45)" },
  beatOne: { height: 11, width: 1.5, backgroundColor: colors.ok },
  loop: {
    position: "absolute",
    top: 2,
    bottom: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: "rgba(56,189,248,0.55)",
    backgroundColor: "rgba(56,189,248,0.12)",
    borderRadius: 3,
  },
  loopOn: { borderColor: colors.loop, backgroundColor: "rgba(56,189,248,0.28)" },
  tempo: {
    position: "absolute",
    top: 2,
    borderLeftWidth: 2,
    borderColor: colors.tempo,
    backgroundColor: "rgba(167,139,250,0.22)",
    paddingHorizontal: 4,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  tempoPressed: { backgroundColor: "rgba(167,139,250,0.4)" },
  tempoText: { color: colors.text, fontSize: 9, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
