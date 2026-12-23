import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ChoreoSummary } from "@/lib/localChoreo";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { PREVIEW_ASPECT, StagePreview } from "./StagePreview";

export type CardTag = {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  /** 알고 있어야 하는 상태: 그림만 두지 않고 글로도 보인다 */
  strong?: boolean;
};

type Props<T extends ChoreoSummary> = {
  item: T;
  tag: CardTag | null;
  /** 넓은 카드에는 고친 때도 적는다 */
  roomy: boolean;
  onOpen: (item: T, mode: "edit" | "play") => void;
  onMenu: (item: T, x: number, y: number) => void;
};

/** 1:05 처럼 */
function clock(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function Card<T extends ChoreoSummary>({ item, tag, roomy, onOpen, onMenu }: Props<T>) {
  const meta = [`${item.dancerCount}명`, `대형 ${item.formationCount}`, roomy && item.updatedAt ? timeAgo(item.updatedAt) : ""];
  const length = item.durationMs;
  return (
    <View style={styles.card}>
      <Pressable
        style={({ pressed }) => pressed && styles.pressed}
        onPress={() => onOpen(item, "edit")}
        onLongPress={(e) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} 편집`}
      >
        <View style={styles.stage}>
          <StagePreview preview={item.preview} />
        </View>
      </Pressable>
      <View style={styles.titleRow}>
        <Text style={styles.title} numberOfLines={1} onPress={() => onOpen(item, "edit")}>
          {item.title}
        </Text>
        {tag ? <Ionicons name={tag.icon} size={14} color={colors.textSub} accessibilityLabel={tag.text} /> : null}
        <Pressable
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          onPress={(e) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${item.title} 메뉴`}
        >
          <Ionicons name="ellipsis-horizontal" size={17} color={colors.textSub} />
        </Pressable>
      </View>
      <View style={styles.metaRow}>
        <Pressable
          style={({ pressed }) => [styles.play, pressed && styles.pressed]}
          onPress={() => onOpen(item, "play")}
          hitSlop={{ top: 8, bottom: 10, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`${item.title} 재생`}
        >
          <Ionicons name="play" size={11} color={colors.text} />
          <Text style={styles.playText}>{length == null ? "재생" : clock(length)}</Text>
        </Pressable>
        <Text style={[styles.meta, tag?.strong && styles.metaStrong]} numberOfLines={1}>
          {tag?.strong ? tag.text : meta.filter(Boolean).join(" · ")}
        </Text>
      </View>
    </View>
  );
}

/** 목록의 대형 하나: 큰 무대 그림, 제목, 재생 시간. 다른 카드가 바뀌어도 다시 그리지 않는다 */
export const StageCard = memo(Card) as typeof Card;

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  stage: { aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4, height: 24, marginTop: 8, paddingLeft: 2 },
  title: { flex: 1, minWidth: 0, color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: "600" },
  more: { width: 28, height: 24, alignItems: "center", justifyContent: "center" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, height: 24, marginTop: 4 },
  play: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 24,
    paddingLeft: 8,
    paddingRight: 10,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  playText: { color: colors.text, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  meta: { flex: 1, minWidth: 0, color: colors.textSub, fontSize: 12 },
  metaStrong: { color: colors.text },
});
