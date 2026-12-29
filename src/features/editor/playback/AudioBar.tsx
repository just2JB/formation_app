import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { formatRate, formatTime } from "@/model/formationModel";
import { PlayIcon } from "./PlayIcon";
import { LoopQuickButton, RateQuickButton, VolumeButton, type QuickAnchor, type QuickKind } from "./QuickButtons";
import { RewindButton } from "./RewindButton";
import { TimeText } from "./TimeText";
import type { PlaybackSettings } from "./usePlaybackSettings";
import type { Transport } from "./useTransport";

type Props = {
  /** phone: 음원 버튼에 배속 · 반복 표시 · land: 폰 가로 · wide: 배속 · 구간 반복 버튼까지 */
  shape: "phone" | "land" | "wide";
  play: Transport;
  settings: PlaybackSettings;
  /** 음원을 연결했는지 */
  linked: boolean;
  /** 음원 버튼 글자 */
  text: string;
  onQuick: (kind: QuickKind, anchor: QuickAnchor) => void;
  onOpenSettings: () => void;
};

/** 편집 화면의 재생 줄: 시간 · 재생 · 볼륨 · 음원 (웹 AudioBar) */
export const AudioBar = memo(function AudioBar({ shape, play, settings, linked, text, onQuick, onOpenSettings }: Props) {
  const { rate, volume, setVolume } = settings;
  const { time, busy, loop } = play;
  const playRef = useSpot("play");
  const soundRef = useSpot("sound");
  const wide = shape === "wide";
  return (
    <View style={[styles.bar, wide && styles.barWide, shape === "land" && styles.barLand]}>
      <TimeText time={time} style={styles.time}>
        <Text style={styles.total}> / {formatTime(play.endMs)}</Text>
      </TimeText>

      <View style={styles.controls}>
        {wide ? <LoopQuickButton on={loop.on} onOpen={onQuick} /> : null}
        <RewindButton time={time} busy={busy} style={styles.rewind} onPress={play.rewind} />
        <Pressable ref={playRef} style={styles.play} onPress={play.toggle} accessibilityRole="button" accessibilityLabel={play.label}>
          <PlayIcon on={busy} waiting={play.waiting} size={17} />
        </Pressable>
        <VolumeButton volume={volume} onVolume={setVolume} onOpen={onQuick} size={32} iconSize={16} />
        {wide ? <RateQuickButton rate={rate} onOpen={onQuick} /> : null}
      </View>

      <View style={styles.right}>
        <Pressable ref={soundRef} style={[styles.track, linked && styles.trackOn]} onPress={onOpenSettings}>
          <Ionicons name="musical-notes" size={13} color={linked ? colors.text : colors.textSub} />
          <Text style={[styles.trackName, linked && { color: colors.text }]} numberOfLines={1}>
            {text}
          </Text>
          {wide ? <Ionicons name="options-outline" size={13} color={colors.textSub} /> : null}
          {!wide && rate !== 1 ? <Text style={styles.chip}>{formatRate(rate)}</Text> : null}
          {!wide && loop.on ? <Ionicons name="repeat" size={12} color={colors.loop} /> : null}
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.bg,
    gap: 8,
  },
  barWide: { borderTopWidth: 0, paddingTop: 2, paddingBottom: 8 },
  barLand: { paddingBottom: 4 },
  time: { flex: 1, textAlign: "right", color: colors.text, fontSize: 12, fontVariant: ["tabular-nums"] },
  total: { color: colors.textSub },
  controls: { flexDirection: "row", alignItems: "center", gap: 6 },
  rewind: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  play: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  right: { flex: 1, alignItems: "flex-start" },
  track: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: "100%",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  trackOn: { backgroundColor: "rgba(236,236,238,0.11)" },
  trackName: { color: colors.textSub, fontSize: 12, flexShrink: 1 },
  chip: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "700",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.25)",
    borderRadius: radius.pill,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
});
