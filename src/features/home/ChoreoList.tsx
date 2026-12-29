import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useRef, type ComponentRef, type ReactElement } from "react";
import { RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import type { CardTag } from "@/components/CardTitle";
import { Jelly } from "@/components/Jelly";
import { measureNode, ScrollContext, type Scroller } from "@/features/helper/spots";
import { CARD_GAP, useCardGrid } from "@/lib/hooks/useCardGrid";
import { colors, PAGE, radius } from "@/lib/theme";
import type { ChoreoSummary } from "@/model/choreoShelf";
import { t } from "@/model/i18n";
import { StageCard } from "./StageCard";
import { PREVIEW_ASPECT } from "./StagePreview";

export type ChoreoSection<T extends ChoreoSummary> = {
  key: string;
  /** 없으면 제목 줄을 두지 않는다 */
  title?: string;
  /** 팀 색 */
  color?: string | null;
  /** 제목 옆 작은 글 */
  note?: string;
  /** 제목 줄 오른쪽 끝의 새 대형 버튼 */
  onAdd?: () => void;
  items: T[];
  /** 비었을 때 보일 말. 빈 글이면 아무것도 두지 않는다 */
  empty: string;
};

type Props<T extends ChoreoSummary> = {
  sections: ChoreoSection<T>[];
  /** 젤리가 맨 앞 카드의 메뉴를 가리킬 때의 이름 */
  menuSpot: "doc-more" | "cloud-more";
  /** 목록 위에 끼울 알림 */
  notice?: ReactElement | null;
  /** 당겨서 새로 받기 (기기 목록은 늘 최신이라 없다) */
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpen: (item: T, mode: "edit" | "play") => void;
  onMenu: (item: T, x: number, y: number) => void;
  /** 카드를 누르기 시작할 때 */
  onTouch?: (item: T) => void;
  /** 제목 옆에 붙일 표시 */
  tag?: (item: T) => CardTag | null;
  /** 다른 일을 하는 동안 새 대형 버튼을 잠근다 */
  busy?: boolean;
};

/** 이보다 넓은 카드에는 고친 때도 적는다 */
const ROOMY = 210;

/** 대형 카드 목록. 기기 · 클라우드가 같이 쓴다 (웹 PersonalFormations.jsx) */
export function ChoreoList<T extends ChoreoSummary>({
  sections,
  menuSpot,
  notice,
  refreshing = false,
  onRefresh,
  onOpen,
  onMenu,
  onTouch,
  tag,
  busy = false,
}: Props<T>) {
  const { cols, card, pad, bottom } = useCardGrid();
  const firstId = sections.find((section) => section.items.length > 0)?.items[0]._id;
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const listRef = useRef<SectionList<T[], ChoreoSection<T> & { data: T[][] }>>(null);
  /** 젤리가 맨 앞 대형을 가리킬 때: 내려 보고 있었으면 맨 위로 */
  const scroller = useMemo<Scroller>(
    () => ({
      frame: (tell) => measureNode(boxRef.current, tell),
      show: () => listRef.current?.getScrollResponder()?.scrollTo({ y: 0, animated: true }),
    }),
    [],
  );

  return (
    <ScrollContext value={scroller}>
      <View ref={boxRef} collapsable={false} style={styles.box}>
        <SectionList
          ref={listRef}
          sections={sections.map((section) => ({ ...section, data: inRows(section.items, cols) }))}
          keyExtractor={(row) => row[0]._id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={[styles.list, pad, { paddingBottom: bottom }]}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} /> : undefined}
          // 카드마다 무대 그림이 있어 무겁다: 보이는 화면과 그 위아래만 그려 둔다
          initialNumToRender={5}
          maxToRenderPerBatch={4}
          windowSize={7}
          ListHeaderComponent={notice ?? undefined}
          renderSectionHeader={({ section }) =>
            section.title ? (
              <View style={styles.sectionHead}>
                {section.color ? <View style={[styles.dot, { backgroundColor: section.color }]} /> : null}
                <Text style={styles.sectionTitle} numberOfLines={1} accessibilityRole="header">
                  {section.title}
                </Text>
                {section.note ? <Text style={styles.sectionNote}>{section.note}</Text> : null}
                {section.onAdd ? (
                  <Jelly
                    feel="icon"
                    style={styles.add}
                    onPress={section.onAdd}
                    disabled={busy}
                    dim={busy}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t("{title} 새 대형", { title: section.title })}
                  >
                    <Ionicons name="add" size={20} color={colors.text} />
                  </Jelly>
                ) : null}
              </View>
            ) : null
          }
          renderSectionFooter={({ section }) =>
            section.data.length === 0 && section.empty ? (
              <View style={styles.emptyBox}>
                <Text style={styles.empty}>{section.empty}</Text>
              </View>
            ) : null
          }
          renderItem={({ item: row }) => (
            <View style={styles.row}>
              {row.map((item) => (
                <StageCard key={item._id} first={item._id === firstId} menuSpot={menuSpot} item={item} tag={tag?.(item) ?? null} roomy={card >= ROOMY} onOpen={onOpen} onMenu={onMenu} onTouch={onTouch} />
              ))}
              {/* 마지막 줄이 덜 차도 카드 폭이 같게 */}
              {Array.from({ length: cols - row.length }, (_, i) => (
                <View key={`blank${i}`} style={styles.blank} />
              ))}
            </View>
          )}
        />
      </View>
    </ScrollContext>
  );
}

/** 목록을 받는 동안 카드가 놓일 자리 */
export function ListSkeleton({ rows = 2, title = true }: { rows?: number; title?: boolean }) {
  const { cols, pad } = useCardGrid();
  return (
    <View
      style={[styles.list, pad]}
      accessibilityLabel={t("목록을 받는 중")}
      accessibilityState={{ busy: true }}
    >
      {title ? <View style={[styles.bone, styles.boneHead]} /> : null}
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={styles.row}>
          {Array.from({ length: cols }, (_c, c) => (
            <View key={c} style={styles.blank}>
              <View style={styles.boneStage} />
              <View style={[styles.bone, { width: "70%", marginTop: 13 }]} />
              <View style={[styles.bone, { width: "45%", marginTop: 12 }]} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function inRows<T>(items: T[], cols: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return rows;
}

const styles = StyleSheet.create({
  box: { flex: 1 },
  list: { width: "100%", maxWidth: PAGE.max, alignSelf: "center", paddingTop: 4 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32, marginTop: 12, marginBottom: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sectionTitle: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  sectionNote: { color: colors.textSub, fontSize: 12 },
  add: { marginLeft: "auto", width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  emptyBox: { marginBottom: 12, paddingVertical: 24, paddingHorizontal: 16, borderRadius: radius.lg, alignItems: "center", backgroundColor: colors.surface },
  empty: { color: colors.textSub, fontSize: 14, textAlign: "center" },
  row: { flexDirection: "row", gap: CARD_GAP, marginBottom: 20 },
  blank: { flex: 1, minWidth: 0 },
  bone: { height: 12, borderRadius: 6, backgroundColor: colors.surface2 },
  boneHead: { width: 88, height: 14, marginTop: 21, marginBottom: 17 },
  boneStage: { aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, backgroundColor: colors.surface },
});
