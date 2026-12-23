import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { CardTitle } from "@/components/CardTitle";
import { WaveBars } from "@/components/WaveBars";
import type { PlayerItem } from "@/lib/playerShelf";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { formatBytes, formatClock } from "@/model/format";
import { resumeAt } from "@/model/playerItem";

export const MEDIA_ASPECT = 16 / 9;

type Props = {
  item: PlayerItem;
  /** 카드 폭 */
  width: number;
  onOpen: (item: PlayerItem) => void;
  onMenu: (item: PlayerItem, x: number, y: number) => void;
};

/** 목록의 영상 · 음원 하나: 장면이나 파형, 길이, 두고 간 자리. 다른 카드가 바뀌어도 다시 그리지 않는다 */
export const MediaCard = memo(function MediaCard({ item, width, onOpen, onMenu }: Props) {
  const { name, durationMs, thumbUri, video, wave } = item;
  const height = width / MEDIA_ASPECT;
  const at = durationMs > 0 ? resumeAt(item) / durationMs : 0;
  return (
    <View style={{ width }}>
      <Pressable
        style={({ pressed }) => pressed && styles.pressed}
        onPress={() => onOpen(item)}
        onLongPress={(e) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        accessibilityRole="button"
        accessibilityLabel={`${name} 재생`}
      >
        <View style={[styles.art, { height }]}>
          {thumbUri ? (
            <Image source={{ uri: thumbUri }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />
          ) : wave ? (
            <WaveBars wave={wave} width={width - 28} height={height * 0.5} color={colors.textSub} />
          ) : (
            <Ionicons name={video ? "film-outline" : "musical-notes-outline"} size={28} color={colors.textMuted} />
          )}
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
        </View>
      </Pressable>
      <CardTitle title={name} onPress={() => onOpen(item)} onMenu={(x, y) => onMenu(item, x, y)} />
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
  meta: { marginTop: 4, paddingLeft: 2, color: colors.textSub, fontSize: 12, lineHeight: 18 },
});
