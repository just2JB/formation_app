import { Ionicons } from "@expo/vector-icons";
import type { ReactElement } from "react";
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ChoreoSummary } from "@/lib/localChoreo";
import { colors, PAGE, radius } from "@/lib/theme";
import { StageCard, type CardTag } from "./StageCard";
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
  /** 목록 위에 끼울 알림 */
  notice?: ReactElement | null;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (item: T, mode: "edit" | "play") => void;
  onMenu: (item: T, x: number, y: number) => void;
  /** 제목 옆에 붙일 표시 */
  tag?: (item: T) => CardTag | null;
  /** 다른 일을 하는 동안 새 대형 버튼을 잠근다 */
  busy?: boolean;
};

const GAP = 14;
const LIST_BOTTOM = 48;
/** 이보다 넓은 카드에는 고친 때도 적는다 */
const ROOMY = 210;
/** 어림 카드 폭. 낮은 화면(폰 가로)에서는 한 줄이 화면을 다 채우지 않게 더 작게 */
const CARD = 260;
const CARD_LOW = 200;

/** 한 줄에 놓을 카드 수와 카드 폭 */
function useGrid() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const room = Math.min(width, PAGE.max) - PAGE.pad * 2 - insets.left - insets.right;
  const cols = Math.max(2, Math.round(room / (height <= 500 ? CARD_LOW : CARD)));
  return { cols, card: (room - GAP * (cols - 1)) / cols, insets };
}

/** 대형 카드 목록. 기기 · 클라우드가 같이 쓴다 (웹 PersonalFormations.jsx) */
export function ChoreoList<T extends ChoreoSummary>({ sections, notice, refreshing, onRefresh, onOpen, onMenu, tag, busy = false }: Props<T>) {
  // 폰 가로에서 노치가 카드 왼쪽 · 오른쪽을 가리지 않게
  const { cols, card, insets } = useGrid();

  return (
    <SectionList
      sections={sections.map((section) => ({ ...section, data: inRows(section.items, cols) }))}
      keyExtractor={(row) => row[0]._id}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={[
        styles.list,
        { paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right, paddingBottom: LIST_BOTTOM + insets.bottom },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />}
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
              <Pressable
                style={({ pressed }) => [styles.add, (pressed || busy) && { opacity: 0.5 }]}
                onPress={section.onAdd}
                disabled={busy}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${section.title} 새 대형`}
              >
                <Ionicons name="add" size={20} color={colors.text} />
              </Pressable>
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
            <StageCard key={item._id} item={item} tag={tag?.(item) ?? null} roomy={card >= ROOMY} onOpen={onOpen} onMenu={onMenu} />
          ))}
          {/* 마지막 줄이 덜 차도 카드 폭이 같게 */}
          {Array.from({ length: cols - row.length }, (_, i) => (
            <View key={`blank${i}`} style={styles.blank} />
          ))}
        </View>
      )}
    />
  );
}

/** 목록을 받는 동안 카드가 놓일 자리 */
export function ListSkeleton({ rows = 2, title = true }: { rows?: number; title?: boolean }) {
  const { cols, insets } = useGrid();
  return (
    <View
      style={[styles.list, { paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right }]}
      accessibilityLabel="목록을 받는 중"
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
  list: { width: "100%", maxWidth: PAGE.max, alignSelf: "center", paddingTop: 4 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32, marginTop: 12, marginBottom: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sectionTitle: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  sectionNote: { color: colors.textSub, fontSize: 12 },
  add: { marginLeft: "auto", width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  emptyBox: { marginBottom: 12, paddingVertical: 24, paddingHorizontal: 16, borderRadius: radius.lg, alignItems: "center", backgroundColor: colors.surface },
  empty: { color: colors.textSub, fontSize: 14, textAlign: "center" },
  row: { flexDirection: "row", gap: GAP, marginBottom: 20 },
  blank: { flex: 1, minWidth: 0 },
  bone: { height: 12, borderRadius: 6, backgroundColor: colors.surface2 },
  boneHead: { width: 88, height: 14, marginTop: 21, marginBottom: 17 },
  boneStage: { aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, backgroundColor: colors.surface },
});
