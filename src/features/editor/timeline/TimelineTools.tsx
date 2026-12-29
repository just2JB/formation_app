import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Ticker } from "@/model/ticker";
import type { TimelineZoom } from "./useTimelineZoom";

type ToolProps = {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  disabled: boolean;
  onPress: () => void;
};

const Tool = ({ icon, label, disabled, onPress }: ToolProps) => (
  <Pressable
    style={[styles.tool, disabled && styles.off]}
    disabled={disabled}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Ionicons name={icon} size={13} color={colors.text} />
  </Pressable>
);

type Props = { zoom: TimelineZoom; time: Ticker; lastEndMs: number; onSeek: (ms: number) => void };

/** 타임라인 오른쪽 위: 축소 · 확대 · 마지막 대형 끝으로 (이미 거기 있으면 누를 것이 없다) */
export function TimelineTools({ zoom, time, lastEndMs, onSeek }: Props) {
  const there = useTicker(time, (t) => t >= lastEndMs - 1);
  const zoomRef = useSpot("time-zoom");
  return (
    <View style={styles.tools} pointerEvents="box-none">
      <View ref={zoomRef} collapsable={false} style={styles.steps}>
        <Tool icon="remove" label={t("타임라인 축소")} disabled={!zoom.canZoomOut} onPress={zoom.zoomOut} />
        <Tool icon="add" label={t("타임라인 확대")} disabled={!zoom.canZoomIn} onPress={zoom.zoomIn} />
      </View>
      <Tool icon="play-skip-forward" label={t("마지막 대형 끝으로")} disabled={there} onPress={() => onSeek(lastEndMs)} />
    </View>
  );
}

const styles = StyleSheet.create({
  tools: {
    position: "absolute",
    right: 8,
    top: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 2,
    borderRadius: 999,
    backgroundColor: "rgba(24,24,26,0.92)",
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  steps: { flexDirection: "row", gap: 2 },
  tool: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  off: { opacity: 0.3 },
});
