import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { CardTitle, type CardTag } from "@/components/CardTitle";
import { Jelly } from "@/components/Jelly";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import type { ChoreoSummary } from "@/model/choreoShelf";
import { formatClock } from "@/model/format";
import { PREVIEW_ASPECT, StagePreview } from "./StagePreview";

type Props<T extends ChoreoSummary> = {
  item: T;
  tag: CardTag | null;
  /** 넓은 카드에는 고친 때도 적는다 */
  roomy: boolean;
  onOpen: (item: T, mode: "edit" | "play") => void;
  onMenu: (item: T, x: number, y: number) => void;
  onTouch?: (item: T) => void;
};

function Card<T extends ChoreoSummary>({ item, tag, roomy, onOpen, onMenu, onTouch }: Props<T>) {
  const meta = [`${item.dancerCount}명`, `대형 ${item.formationCount}`, roomy && item.updatedAt ? timeAgo(item.updatedAt) : ""];
  const length = item.durationMs;
  const touch = onTouch && (() => onTouch(item));
  const edit = () => onOpen(item, "edit");
  const hold = (e: GestureResponderEvent) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY);
  return (
    <View style={styles.card}>
      <Jelly
        feel="card"
        onPressIn={touch}
        onPress={edit}
        onLongPress={hold}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} 편집`}
      >
        <View style={styles.stage}>
          <StagePreview preview={item.preview} />
        </View>
      </Jelly>
      <CardTitle title={item.title} tag={tag} onPress={edit} onLongPress={hold} onMenu={(x, y) => onMenu(item, x, y)} />
      <View style={styles.metaRow}>
        <Jelly
          feel="chip"
          style={styles.play}
          onPressIn={touch}
          onPress={() => onOpen(item, "play")}
          hitSlop={{ top: 8, bottom: 10, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`${item.title} 재생`}
        >
          <Ionicons name="play" size={11} color={colors.text} />
          <Text style={styles.playText}>{length == null ? "재생" : formatClock(length)}</Text>
        </Jelly>
        <Text style={[styles.meta, tag?.strong && styles.metaStrong]} numberOfLines={1} onPress={edit} onLongPress={hold}>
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
  stage: { aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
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
