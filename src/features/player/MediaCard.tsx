import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent, type ViewProps } from "react-native";
import { CardTitle } from "@/components/CardTitle";
import { Jelly } from "@/components/Jelly";
import { useSpot } from "@/features/helper/spots";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { formatBytes, formatClock } from "@/model/format";
import { t } from "@/model/i18n";
import { resumeAt } from "@/model/playerItem";
import { MEDIA_ASPECT, MediaArt } from "./MediaArt";

type Props = {
  item: PlayerItem;
  /** 목록의 첫 파일 */
  first: boolean;
  /** 카드 폭 */
  width: number;
  /** 여러 개를 고르는 중이면 골랐는지 (고르는 중이 아니면 null) */
  picked: boolean | null;
  /** 들어서 옮기는 중: 자리만 흐리게 남긴다 */
  held: boolean;
  onOpen: (item: PlayerItem) => void;
  /** 꾹 눌렀다 */
  onHold: (item: PlayerItem, x: number, y: number) => void;
  onMenu: (item: PlayerItem, x: number, y: number) => void;
  onPick: (item: PlayerItem) => void;
  onLayout?: ViewProps["onLayout"];
};

/** 목록의 영상 · 음원 하나: 장면이나 파형, 길이, 두고 간 자리. 다른 카드가 바뀌어도 다시 그리지 않는다 */
export const MediaCard = memo(function MediaCard({ item, first, width, picked, held, onOpen, onHold, onMenu, onPick, onLayout }: Props) {
  const { name, durationMs, video } = item;
  const height = width / MEDIA_ASPECT;
  const at = durationMs > 0 ? resumeAt(item) / durationMs : 0;
  const picking = picked != null;
  const spotRef = useSpot(first && !picking ? "player-item" : null);
  const press = () => (picking ? onPick(item) : onOpen(item));
  const hold = picking ? undefined : (e: GestureResponderEvent) => onHold(item, e.nativeEvent.pageX, e.nativeEvent.pageY);
  return (
    <View style={[{ width }, held && styles.held]} onLayout={onLayout}>
      <Jelly
        ref={spotRef}
        feel="card"
        onPress={press}
        onLongPress={hold}
        accessibilityRole={picking ? "checkbox" : "button"}
        accessibilityLabel={picking ? name : t("{name} 재생", { name })}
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
      </Jelly>
      <CardTitle title={name} onPress={press} onLongPress={hold} onMenu={picking ? undefined : (x, y) => onMenu(item, x, y)} />
      <Text style={styles.meta} numberOfLines={1} onPress={press} onLongPress={hold}>
        {[video ? t("영상") : t("음원"), item.bytes > 0 ? formatBytes(item.bytes) : "", timeAgo(item.openedAt)].filter(Boolean).join(" · ")}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  held: { opacity: 0.3 },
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
