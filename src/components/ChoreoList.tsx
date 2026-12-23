import { Ionicons } from "@expo/vector-icons";
import type { ReactElement } from "react";
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ChoreoSummary } from "@/lib/localChoreo";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { StagePreview } from "./StagePreview";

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
  /** 비었을 때 보일 말 */
  empty: string;
};

export type CardTag = { icon: keyof typeof Ionicons.glyphMap; text: string };

type Props<T extends ChoreoSummary> = {
  sections: ChoreoSection<T>[];
  header: ReactElement;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (item: T, mode: "edit" | "play") => void;
  onMenu: (item: T, x: number, y: number) => void;
  /** 제목 옆에 붙일 표시 */
  tag?: (item: T) => CardTag | null;
  /** 다른 일을 하는 동안 새 대형 버튼을 잠근다 */
  busy?: boolean;
};

/** 대형 카드 목록 (웹 PersonalFormations.jsx + FormationApp.css: 720px 부터 2열). 기기 · 클라우드가 같이 쓴다 */
export function ChoreoList<T extends ChoreoSummary>({ sections, header, refreshing, onRefresh, onOpen, onMenu, tag, busy = false }: Props<T>) {
  const { width } = useWindowDimensions();
  const cols = width >= 720 ? 2 : 1;
  // 폰 가로에서 노치가 카드 왼쪽 · 오른쪽을 가리지 않게
  const insets = useSafeAreaInsets();

  return (
    <SectionList
      sections={sections.map((section) => ({ ...section, data: inRows(section.items, cols) }))}
      keyExtractor={(row) => row[0]._id}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={[
        styles.list,
        { paddingLeft: LIST_PAD + insets.left, paddingRight: LIST_PAD + insets.right, paddingBottom: LIST_BOTTOM + insets.bottom },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />}
      ListHeaderComponent={header}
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
                <Ionicons name="add" size={14} color={colors.text} />
                <Text style={styles.addText}>새 대형</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null
      }
      renderSectionFooter={({ section }) =>
        section.data.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>{section.empty}</Text>
          </View>
        ) : null
      }
      renderItem={({ item: row }) => (
        <View style={styles.row}>
          {row.map((item) => (
            <View key={item._id} style={styles.cell}>
              <Card item={item} tag={tag?.(item) ?? null} onOpen={onOpen} onMenu={onMenu} />
            </View>
          ))}
          {/* 마지막 줄이 덜 차도 카드 폭이 같게 */}
          {row.length < cols ? <View style={styles.cell} /> : null}
        </View>
      )}
    />
  );
}

function inRows<T>(items: T[], cols: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return rows;
}

type CardProps<T extends ChoreoSummary> = Pick<Props<T>, "onOpen" | "onMenu"> & { item: T; tag: CardTag | null };

function Card<T extends ChoreoSummary>({ item, tag, onOpen, onMenu }: CardProps<T>) {
  return (
    <View style={styles.card}>
      <Pressable
        style={({ pressed }) => [styles.cardOpen, pressed && { opacity: 0.7 }]}
        onPress={() => onOpen(item, "edit")}
        onLongPress={(e) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
      >
        <View style={styles.thumb}>
          <StagePreview preview={item.preview} />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.titleRow}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.title}
            </Text>
            {tag ? (
              <View style={styles.tag}>
                <Ionicons name={tag.icon} size={12} color={colors.textSub} />
                <Text style={styles.tagText}>{tag.text}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.cardMeta} numberOfLines={1}>
            인원 {item.dancerCount} · 대형 {item.formationCount}
            {item.updatedAt ? ` · ${timeAgo(item.updatedAt)}` : ""}
          </Text>
        </View>
      </Pressable>
      <Pressable
        style={styles.cardActionBtn}
        onPress={() => onOpen(item, "play")}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} 재생`}
      >
        <Ionicons name="play" size={15} color={colors.text} />
      </Pressable>
      <Pressable
        style={styles.cardActionBtn}
        onPress={(e) => onMenu(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} 메뉴`}
      >
        <Ionicons name="ellipsis-horizontal" size={16} color={colors.textSub} />
      </Pressable>
    </View>
  );
}

const LIST_PAD = 16;
const LIST_BOTTOM = 48;

const styles = StyleSheet.create({
  list: { width: "100%", maxWidth: 960, alignSelf: "center", padding: LIST_PAD },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28, marginTop: 14, marginBottom: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  sectionTitle: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  sectionNote: { color: colors.textSub, fontSize: 12 },
  add: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 28,
    paddingLeft: 8,
    paddingRight: 11,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.1)",
  },
  addText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  emptyBox: {
    backgroundColor: "rgba(236,236,238,0.04)",
    borderRadius: radius.lg,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  empty: { color: colors.textSub, fontSize: 14, textAlign: "center" },
  row: { flexDirection: "row", gap: 10 },
  cell: { flex: 1, minWidth: 0 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface2,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 6,
    marginBottom: 10,
  },
  cardOpen: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 64, alignItems: "center" },
  cardBody: { flex: 1, minWidth: 0, gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { flexShrink: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
  tag: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 3 },
  tagText: { color: colors.textSub, fontSize: 11, fontWeight: "600" },
  cardMeta: { color: colors.textSub, fontSize: 12 },
  cardActionBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
