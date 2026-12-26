import { Pressable, StyleSheet, Text } from "react-native";
import { HeaderIcon, PageHeader } from "@/components/PageHeader";
import { confirmRemove } from "@/lib/dialogs";
import type { RunJob } from "@/lib/hooks/useJob";
import { removePlayerItems, type PlayerItem } from "@/lib/storage/playerShelf";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { REMOVE_NOTE } from "./useMediaMenu";
import { useMoveMenu } from "./useMoveMenu";

type Props = {
  items: PlayerItem[];
  ids: string[];
  onIds: (ids: string[]) => void;
  onStop: () => void;
  run: RunJob;
};

/** 여러 개를 고르는 동안의 맨 위 줄: 고른 수, 모두 선택, 옮기기, 삭제 */
export function PickHeader({ items, ids, onIds, onStop, run }: Props) {
  const move = useMoveMenu(onStop);
  const chosen = items.filter((item) => ids.includes(item.id));
  const count = chosen.length;
  const all = count === items.length;
  const remove = () =>
    confirmRemove(
      t("파일 {n}개 삭제", { n: count }),
      t(REMOVE_NOTE),
      t("삭제"),
      () =>
        void run(async () => {
          onStop();
          await removePlayerItems(ids);
        }, t("지우지 못했어요.")),
    );
  return (
    <>
      <PageHeader
        lead={{ icon: "close", label: t("선택 끝내기"), onPress: onStop }}
        title={
          <Text style={styles.count} numberOfLines={1} accessibilityRole="header" accessibilityLiveRegion="polite">
            {count > 0 ? t("{n}개 선택", { n: count }) : t("선택")}
          </Text>
        }
      >
        <Pressable
          style={({ pressed }) => [styles.all, pressed && styles.dim]}
          onPress={() => onIds(all ? [] : items.map((item) => item.id))}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="button"
        >
          <Text style={styles.allText}>{all ? t("모두 해제") : t("모두 선택")}</Text>
        </Pressable>
        <HeaderIcon
          icon="folder-outline"
          label={t("폴더로 옮기기")}
          disabled={count === 0}
          onPress={(e) => move.open(chosen, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        />
        <HeaderIcon icon="trash-outline" label={t("삭제")} disabled={count === 0} onPress={remove} />
      </PageHeader>
      {move.element}
    </>
  );
}

const styles = StyleSheet.create({
  count: { color: colors.text, fontSize: 18, lineHeight: 26, fontWeight: "700", fontVariant: ["tabular-nums"] },
  all: { height: 36, justifyContent: "center", paddingHorizontal: 8 },
  allText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  dim: { opacity: 0.6 },
});
