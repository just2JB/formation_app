import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CardTitle } from "@/components/CardTitle";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { formatBytes, formatClock } from "@/model/format";
import { resumeAt } from "@/model/playerItem";
import { MEDIA_ASPECT, MediaArt } from "./MediaArt";

type Props = {
  item: PlayerItem;
  /** 카드 폭 */
  width: number;
  /** 여러 개를 고르는 중이면 골랐는지 (고르는 중이 아니면 null) */
  picked: boolean | null;
  onOpen: (item: PlayerItem) => void;
  onMenu: (item: PlayerItem, x: number, y: number) => void;
  onPick: (item: PlayerItem) => void;
};

/** 목록의 영상 · 음원 하나: 장면이나 파형, 길이, 두고 간 자리. 다른 카드가 바뀌어도 다시 그리지 않는다 */
export const MediaCard = memo(function MediaCard({ item, width, picked, onOpen, onMenu, onPick }: Props) {
  const { name, durationMs, video } = item;
  const height = width / MEDIA_ASPECT;
  const at = durationMs > 0 ? resumeAt(item) / durationMs : 0;
  const picking = picked != null;
  const press = () => (picking ? onPick(item) : onOpen(item));
  return (
    <View style={{ width }}>
      <Pressable
        style={({ pressed }) => pressed && styles.pressed}
        onPress={press}
        onLongPress={picking ? undefined : (e) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        accessibilityRole={picking ? "checkbox" : "button"}
        accessibilityLabel={picking ? name : `${name} 재생`}
        aria-checked={picked ?? undefined}
      >
        <View style={[styles.art, { height }]}>
          <MediaArt item={item} width={width} height={height} />
          {durationMs > 0 ? (
            <View style={styles.length}>
              <Text style={styles.lengthText}>{formatClock(durationMs)}</Text>
            </View>
          ) : null}
          {at > 0 ? (
            <View style={styles.track}>
              <View style={[styles.done, { width: `${at * 100}%` }]} />
            </View>
          ) : null}
          {picked ? <View style={styles.ring} /> : null}
          {picking ? (
            <View style={[styles.check, picked && styles.checked]}>{picked ? <Ionicons name="checkmark" size={16} color={colors.bg} /> : null}</View>
          ) : null}
        </View>
      </Pressable>
      <CardTitle title={name} onPress={press} onMenu={picking ? undefined : (x, y) => onMenu(item, x, y)} />
      <Text style={styles.meta} numberOfLines={1}>
        {[video ? "영상" : "음원", item.bytes > 0 ? formatBytes(item.bytes) : "", timeAgo(item.openedAt)].filter(Boolean).join(" · ")}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  art: { alignItems: "center", justifyContent: "center", borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  length: { position: "absolute", right: 8, bottom: 8, paddingHorizontal: 6, borderRadius: 6, backgroundColor: "rgba(11,11,12,0.72)" },
  lengthText: { color: colors.text, fontSize: 11, lineHeight: 18, fontWeight: "600", fontVariant: ["tabular-nums"] },
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3, backgroundColor: "rgba(236,236,238,0.2)" },
  done: { height: 3, backgroundColor: colors.text },
  ring: { ...StyleSheet.absoluteFill, borderWidth: 2, borderColor: colors.text, borderRadius: radius.lg },
  check: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(11,11,12,0.48)",
  },
  checked: { backgroundColor: colors.text },
  meta: { marginTop: 4, paddingLeft: 2, color: colors.textSub, fontSize: 12, lineHeight: 18 },
});
