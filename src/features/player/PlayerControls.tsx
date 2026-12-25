import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Text as SvgText } from "react-native-svg";
import { colors } from "@/lib/theme";
import { formatRate } from "@/model/formationModel";
import { syncText } from "@/model/soundSync";
import { PlayTime, SeekBar } from "./SeekBar";
import { ToolStrip, type Tool } from "./ToolStrip";
import type { MediaPlayer } from "./useMediaPlayer";

const SKIP_SEC = 5;

type Props = {
  media: MediaPlayer;
  /** 낮은 화면: 버튼을 한 줄에 */
  low: boolean;
  /** 펼쳐 둔 배속 · 구간 반복 · 소리 싱크 */
  tool: Tool | null;
  onTool: (tool: Tool) => void;
  /** 영상만: 좌우 반전 · 전체 화면. 전체 화면으로 바꿀 수 없으면 onFull 이 null */
  video: { mirror: boolean; onMirror: () => void; full: boolean; onFull: (() => void) | null } | null;
};

/** 재생 위치(영상) · 재생 버튼 · 재생 설정. 음원의 위치는 화면 가운데의 파형이 맡는다 */
export function PlayerControls({ media, low, tool, onTool, video }: Props) {
  const { rate, loop, repeat, sync } = media;
  const options = [
    <Option key="rate" label="배속" on={rate !== 1} value={formatRate(rate)} open={tool === "rate"} onPress={() => onTool("rate")}>
      <Text style={styles.rate}>{formatRate(rate)}</Text>
    </Option>,
    <Option key="loop" label="구간 반복" on={loop.on} value={loop.on ? "켜짐" : "꺼짐"} tone={colors.loop} open={tool === "loop"} onPress={() => onTool("loop")}>
      <Ionicons name="repeat" size={ICON} color={loop.on ? colors.loop : colors.text} />
    </Option>,
    <Option key="sync" label="소리 싱크" on={sync !== 0} value={syncText(sync)} open={tool === "sync"} onPress={() => onTool("sync")}>
      <Ionicons name="headset-outline" size={ICON} color={colors.text} />
    </Option>,
    <Option key="repeat" label="전체 반복" on={repeat} value={repeat ? "켜짐" : "꺼짐"} onPress={() => media.setRepeat(!repeat)}>
      <Ionicons name="infinite" size={ICON} color={colors.text} />
    </Option>,
  ];
  if (video) {
    options.push(
      <Option key="mirror" label="좌우 반전" on={video.mirror} value={video.mirror ? "켜짐" : "꺼짐"} onPress={video.onMirror}>
        <Ionicons name="swap-horizontal" size={ICON} color={colors.text} />
      </Option>,
    );
  }
  if (video?.onFull) {
    options.push(
      <Option key="full" label={video.full ? "작은 화면" : "전체 화면"} onPress={video.onFull}>
        <Ionicons name={video.full ? "contract" : "expand"} size={ICON - 1} color={colors.text} />
      </Option>,
    );
  }
  const half = Math.ceil(options.length / 2);

  return low ? (
    <View>
      {tool ? <ToolStrip tool={tool} media={media} /> : null}
      {video ? (
        <View style={styles.lowSeek}>
          <PlayTime media={media} side="now" />
          <View style={styles.fill}>
            <SeekBar media={media} />
          </View>
          <PlayTime media={media} side="end" />
        </View>
      ) : null}
      <View style={styles.lowRow}>
        <View style={styles.lowSide}>{options.slice(0, half)}</View>
        <Transport media={media} size={52} />
        <View style={styles.lowSide}>{options.slice(half)}</View>
      </View>
    </View>
  ) : (
    <View>
      {tool ? <ToolStrip tool={tool} media={media} /> : null}
      {video ? (
        <>
          <SeekBar media={media} />
          <View style={styles.times}>
            <PlayTime media={media} side="now" />
            <PlayTime media={media} side="end" />
          </View>
        </>
      ) : null}
      <Transport media={media} size={68} />
      <View style={styles.options}>{options}</View>
    </View>
  );
}

function Transport({ media, size }: { media: MediaPlayer; size: number }) {
  const { playing, status, toggle, seekBy } = media;
  const locked = status !== "ready";
  return (
    <View style={[styles.transport, { height: size, gap: size * 0.4 }]}>
      <Skip back onPress={() => seekBy(-SKIP_SEC * 1000)} disabled={locked} />
      <Pressable
        style={({ pressed }) => [styles.play, { width: size, height: size, borderRadius: size / 2 }, (pressed || locked) && styles.dim]}
        onPress={toggle}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel={playing ? "멈춤" : "재생"}
      >
        <Ionicons name={playing ? "pause" : "play"} size={size * 0.46} color={colors.bg} style={playing ? undefined : { marginLeft: size * 0.05 }} />
      </Pressable>
      <Skip onPress={() => seekBy(SKIP_SEC * 1000)} disabled={locked} />
    </View>
  );
}

function Skip({ back = false, disabled, onPress }: { back?: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.skip, (pressed || disabled) && styles.dim]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={back ? `${SKIP_SEC}초 뒤로` : `${SKIP_SEC}초 앞으로`}
    >
      <Svg width={34} height={34} viewBox="0 0 28 28">
        <G transform={back ? "translate(28 0) scale(-1 1)" : undefined}>
          <Path d="M20.4 7.8A10 10 0 1 1 14 5.5" stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" fill="none" />
          <Path d="M12.6 2.2L16 5.5L12.6 8.8" stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </G>
        <SvgText x={14} y={19.2} fontSize={10} fontWeight="700" textAnchor="middle" fill={colors.text}>
          {SKIP_SEC}
        </SvgText>
      </Svg>
    </Pressable>
  );
}

type OptionProps = {
  label: string;
  /** 켜져 있는지 */
  on?: boolean;
  /** 화면 읽기에서 읽을 지금 값 */
  value?: string;
  tone?: string;
  /** 위에 줄을 펼치는 버튼: 펼쳐져 있는지 */
  open?: boolean;
  onPress: () => void;
  children: ReactNode;
};

function Option({ label, on = false, value, tone, open, onPress, children }: OptionProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.option, pressed && styles.dim]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label} ${value}` : label}
      accessibilityState={{ selected: on, expanded: open }}
    >
      <View style={[styles.mark, on && (tone ? styles.markLoop : styles.markOn), open && styles.markOpen]}>{children}</View>
      <Text style={[styles.optionText, on && { color: tone ?? colors.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const ICON = 20;

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.5 },
  times: { flexDirection: "row", justifyContent: "space-between" },
  transport: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 8 },
  play: { alignItems: "center", justifyContent: "center", backgroundColor: colors.text },
  skip: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  options: { flexDirection: "row", justifyContent: "center", marginTop: 20 },
  option: { flex: 1, minWidth: 0, maxWidth: 120, alignItems: "center", gap: 4 },
  mark: { minWidth: 48, height: 32, paddingHorizontal: 8, borderRadius: 16, borderWidth: 1, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  markOpen: { borderColor: "rgba(236,236,238,0.4)" },
  markOn: { backgroundColor: "rgba(236,236,238,0.16)" },
  markLoop: { backgroundColor: "rgba(56,189,248,0.18)" },
  rate: { color: colors.text, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  optionText: { color: colors.textSub, fontSize: 11, lineHeight: 16, fontWeight: "500" },
  lowSeek: { flexDirection: "row", alignItems: "center", gap: 12 },
  lowRow: { flexDirection: "row", alignItems: "center" },
  lowSide: { flex: 1, flexDirection: "row", justifyContent: "center" },
});
