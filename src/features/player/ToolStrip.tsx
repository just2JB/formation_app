import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text } from "react-native";
import { Reveal } from "@/components/Reveal";
import { colors, radius } from "@/lib/theme";
import { RATE_MAX, RATE_MIN, RATE_PRESETS, RATE_STEP, formatRate, formatTime } from "@/model/formationModel";
import type { MediaPlayer } from "./useMediaPlayer";

export type Tool = "rate" | "loop";

/** 재생 막대 위에 펼치는 배속 · 구간 반복. 연습하는 동안 계속 쓰므로 버튼을 다시 누를 때까지 펼쳐 둔다 */
export function ToolStrip({ tool, media }: { tool: Tool; media: MediaPlayer }) {
  return (
    <Reveal key={tool} from={8} ms={160} style={styles.strip}>
      {tool === "rate" ? <RateTools media={media} /> : <LoopTools media={media} />}
    </Reveal>
  );
}

function RateTools({ media: { rate, setRate } }: { media: MediaPlayer }) {
  return (
    <>
      <IconChip icon="remove" label="느리게" disabled={rate <= RATE_MIN} onPress={() => setRate(rate - RATE_STEP)} />
      {RATE_PRESETS.map((one) => (
        <Chip key={one} text={formatRate(one)} label={`${one}배속`} on={one === rate} onPress={() => setRate(one)} />
      ))}
      <IconChip icon="add" label="빠르게" disabled={rate >= RATE_MAX} onPress={() => setRate(rate + RATE_STEP)} />
    </>
  );
}

function LoopTools({ media: { loop, setLoopPoint, setLoopOn, clearLoop } }: { media: MediaPlayer }) {
  const { start, end, on } = loop;
  const any = start != null || end != null;
  return (
    <>
      <Chip text={start != null ? `${formatTime(start)}부터` : "여기부터"} loop={start != null} onPress={() => setLoopPoint("start")} />
      <Chip text={end != null ? `${formatTime(end)}까지` : "여기까지"} loop={end != null} onPress={() => setLoopPoint("end")} />
      {start != null && end != null ? <IconChip icon="repeat" label={on ? "구간 반복 끄기" : "구간 반복 켜기"} on={on} onPress={() => setLoopOn(!on)} /> : null}
      {any ? <IconChip icon="trash-outline" label="구간 지우기" onPress={clearLoop} /> : null}
    </>
  );
}

function Chip({ text, label, on = false, loop = false, onPress }: { text: string; label?: string; on?: boolean; loop?: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.chip, styles.fill, on && styles.on, pressed && styles.dim]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on || loop }}
    >
      <Text style={[styles.text, on && styles.textOn, loop && styles.textLoop]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

type IconChipProps = { icon: keyof typeof Ionicons.glyphMap; label: string; on?: boolean; disabled?: boolean; onPress: () => void };

function IconChip({ icon, label, on = false, disabled = false, onPress }: IconChipProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.chip, styles.icon, on && styles.loopOn, (pressed || disabled) && styles.dim]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
    >
      <Ionicons name={icon} size={18} color={on ? colors.loop : colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", gap: 6, height: 40, marginBottom: 12 },
  fill: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.5 },
  chip: { height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  icon: { width: 40 },
  on: { backgroundColor: colors.text },
  loopOn: { backgroundColor: "rgba(56,189,248,0.18)" },
  text: { color: colors.text, fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  textOn: { color: colors.bg },
  textLoop: { color: colors.loop },
});
