import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { CardTitle, type CardTag } from "@/components/CardTitle";
import { Jelly } from "@/components/Jelly";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import type { ChoreoSummary } from "@/model/choreoShelf";
import { formatClock } from "@/model/format";
import { t } from "@/model/i18n";
import { PREVIEW_ASPECT, StagePreview } from "./StagePreview";

type Props<T extends ChoreoSummary> = {
  item: T;
  /** 목록의 맨 앞 */
  first: boolean;
  /** 젤리가 메뉴 버튼을 가리킬 때의 이름 */
  menuSpot: "doc-more" | "cloud-more";
  tag: CardTag | null;
  /** 넓은 카드에는 고친 때도 적는다 */
  roomy: boolean;
  onOpen: (item: T, mode: "edit" | "play") => void;
  onMenu: (item: T, x: number, y: number) => void;
  onTouch?: (item: T) => void;
};

function Card<T extends ChoreoSummary>({ item, first, menuSpot, tag, roomy, onOpen, onMenu, onTouch }: Props<T>) {
  const facts = [t("{n}명", { n: item.dancerCount }), t("대형 {n}#수", { n: item.formationCount }), roomy && item.updatedAt ? timeAgo(item.updatedAt) : ""];
  const meta = tag?.strong ? [t(tag.text)] : facts.filter(Boolean);
  const spotRef = useSpot(first ? "doc" : null);
  const menuRef = useSpot(first ? menuSpot : null);
  const length = item.durationMs;
  const touch = onTouch && (() => onTouch(item));
  const edit = () => onOpen(item, "edit");
  const hold = (e: GestureResponderEvent) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY);
  return (
    <View style={styles.card}>
      <Jelly
        ref={spotRef}
        feel="card"
        onPressIn={touch}
        onPress={edit}
        onLongPress={hold}
        accessibilityRole="button"
        accessibilityLabel={t("{title} 편집", { title: item.title })}
      >
        <View style={styles.stage}>
          <StagePreview preview={item.preview} />
        </View>
      </Jelly>
      <CardTitle title={item.title} tag={tag} onPress={edit} onLongPress={hold} onMenu={(x, y) => onMenu(item, x, y)} menuRef={menuRef} />
      <View style={styles.metaRow}>
        <Jelly
          feel="chip"
          style={styles.play}
          onPressIn={touch}
          onPress={() => onOpen(item, "play")}
          hitSlop={{ top: 8, bottom: 10, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={t("{title} 재생", { title: item.title })}
        >
          <Ionicons name="play" size={11} color={colors.text} />
          <Text style={styles.playText}>{length == null ? t("재생") : formatClock(length)}</Text>
        </Jelly>
        <Pressable style={styles.meta} onPress={edit} onLongPress={hold} accessibilityLabel={meta.join(" · ")}>
          {meta.map((part, i) => (
            <View key={i} style={styles.metaPart}>
              <Text style={[styles.metaText, tag?.strong && styles.metaStrong]} numberOfLines={1}>
                {i ? `· ${part}` : part}
              </Text>
            </View>
          ))}
        </Pressable>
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
  // 한 줄에 다 들어가지 않으면 뒤엣것부터 통째로 빠진다: 다음 줄로 넘어가 가려진다
  meta: { flex: 1, minWidth: 0, height: 24, flexDirection: "row", flexWrap: "wrap", columnGap: 3, overflow: "hidden" },
  metaPart: { height: 24, maxWidth: "100%", justifyContent: "center" },
  metaText: { color: colors.textSub, fontSize: 12 },
  metaStrong: { color: colors.text },
});
