import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchTeamMembers, type TeamMember } from "@/api/choreography";
import { nameMatches } from "@/lib/nameSearch";
import { colors, radius } from "@/lib/theme";
import { DANCER_COLORS, MAX_DANCERS, centerStats, formationLabel } from "@/model/formationModel";
import { PopMenu } from "./PopMenu";
import type { Dancer } from "./Stage";
import { TeamMemberPicker } from "./TeamMemberPicker";
import { MODAL_PROPS } from "@/lib/dialogs";
import { landSheetSize, useEditorLayout } from "@/lib/useEditorLayout";
import { useKeyboardInset } from "@/lib/useKeyboardInset";

type FormationLike = { id: string; name: string; holdMs: number; centerId?: string | null };

type Props = {
  visible: boolean;
  doc: { dancers: Dancer[]; formations: FormationLike[] };
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onRename: (id: string) => void;
  onColor: (ids: string[], color: string) => void;
  onRemove: (ids: string[]) => void;
  onAddDancer: () => void;
  /** 팀 대형이면 그 팀: 팀원을 골라 넣을 수 있다 */
  teamId: string | null;
  onAddMembers: (members: TeamMember[]) => void;
  onSetCenter: (formationIndex: number, dancerId: string | null) => void;
  onClose: () => void;
};

/**
 * 웹 DancerPanel.jsx 이식:
 * - 인원 목록 · 초성 검색 · 모두 선택/해제 · 색 변경 · 이름 변경 · 빼기 · 추가
 * - 팀 대형이면 팀원 골라 넣기
 * - 센터 시간 보기 (`centerStats`) + 대형별 센터 지정 (`setFormationCenter`)
 */
export function DancerPanelModal({
  visible,
  doc,
  selectedIds,
  onSelectIds,
  onRename,
  onColor,
  onRemove,
  onAddDancer,
  teamId,
  onAddMembers,
  onSetCenter,
  onClose,
}: Props) {
  // 폰 가로(21-landscape.css)는 폭이 넓어도 아래 창 · 가운데 좁게
  const { width, height, wide, land } = useEditorLayout();
  // 창은 그대로 두고 목록만 키보드 위까지로 줄인다 (이름 찾기 칸은 창 맨 위라 자리가 안 바뀐다)
  const keyboard = useKeyboardInset();
  const [query, setQuery] = useState("");
  const [colorOpenId, setColorOpenId] = useState<string | null>(null);
  const [centerOpen, setCenterOpen] = useState(false);
  // 센터를 고르는 메뉴 (웹은 select)
  const [centerMenu, setCenterMenu] = useState<{ index: number; autoName: string; x: number; y: number } | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const searching = query.trim() !== "";
  const room = MAX_DANCERS - doc.dancers.length;
  const full = room <= 0;
  const members = useTeamMembers(teamId);
  const freeMembers = useMemo(() => {
    const linked = new Set(doc.dancers.map((d) => d.memberId));
    return members.filter((m) => !linked.has(m._id));
  }, [members, doc.dancers]);

  const shownDancers = useMemo(
    () =>
      doc.dancers
        .map((dancer, index) => ({ dancer, index }))
        .filter(({ dancer }) => nameMatches(dancer.name, query)),
    [doc.dancers, query],
  );
  const shownIds = shownDancers.map(({ dancer }) => dancer.id);
  const allShownSelected = shownIds.length > 0 && shownIds.every((id) => selectedSet.has(id));

  const center = useMemo(
    () =>
      centerOpen
        ? (centerStats(doc) as {
            totalMs: number;
            byId: Record<string, number>;
            perFormation: { id: string | null; autoId: string | null; manual: boolean; ms: number }[];
          })
        : null,
    [centerOpen, doc],
  );
  const centerRows = center
    ? doc.dancers
        .map((d) => ({ dancer: d, ms: center.byId[d.id] ?? 0 }))
        .filter((r) => r.ms > 0)
        .sort((a, b) => b.ms - a.ms)
    : [];

  const toggleSelect = (id: string) => {
    onSelectIds(selectedSet.has(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  };

  return (
    <Modal visible={visible} transparent animationType={wide ? "fade" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <View style={wide ? styles.drawerBackdrop : styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            wide ? styles.drawerPanel : [styles.sheetPanel, land && landSheetSize(width, height)],
            keyboard > 0 && { paddingBottom: keyboard },
          ]}
        >
          <SafeAreaView style={styles.screen} edges={wide ? ["top", "bottom"] : ["bottom"]}>
            {!wide ? <View style={styles.sheetHandle} /> : null}
            <View style={styles.header}>
          <Text style={styles.title}>
            인원 <Text style={styles.count}>{doc.dancers.length}</Text>
          </Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.close}>닫기</Text>
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
          {doc.dancers.length + freeMembers.length > 1 ? (
            <View style={styles.searchBox}>
              <TextInput
                style={styles.searchInput}
                placeholder="이름 찾기 (초성도 돼요)"
                placeholderTextColor={colors.textMuted}
                value={query}
                onChangeText={setQuery}
              />
              {query ? (
                <Pressable onPress={() => setQuery("")} hitSlop={8}>
                  <Text style={styles.clearBtn}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {doc.dancers.length > 0 ? (
            <View style={styles.rowBetween}>
              <Text style={styles.meta}>
                {searching ? `${shownDancers.length}명 찾음` : `${selectedIds.length}명 고름`}
              </Text>
              {shownIds.length > 0 ? (
                <Pressable onPress={() => onSelectIds(allShownSelected ? [] : shownIds)}>
                  <Text style={styles.link}>
                    {allShownSelected ? "선택 해제" : searching ? "찾은 사람 모두 선택" : "모두 선택"}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <Text style={styles.empty}>{freeMembers.length ? "아래에서 팀원이나 댄서를 추가해 주세요." : "아래에서 댄서를 추가해 주세요."}</Text>
          )}

          {shownDancers.map(({ dancer, index }) => {
            const on = selectedSet.has(dancer.id);
            return (
              <View key={dancer.id} style={[styles.rowCard, on && styles.rowCardOn]}>
                <View style={styles.rowMain}>
                  <Pressable style={[styles.numBtn, on && styles.numBtnOn]} onPress={() => toggleSelect(dancer.id)}>
                    <Text style={[styles.numText, on && { color: colors.bg }]}>{index + 1}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.colorDot, { backgroundColor: dancer.color }]}
                    onPress={() => setColorOpenId((cur) => (cur === dancer.id ? null : dancer.id))}
                  />
                  <Pressable style={{ flex: 1 }} onPress={() => onRename(dancer.id)}>
                    <Text style={styles.nameText} numberOfLines={1}>
                      {dancer.name}
                    </Text>
                  </Pressable>
                  {dancer.memberId ? <Text style={styles.badge}>팀원</Text> : null}
                  {/* 묻는 창은 편집기가 띄운다 (웹 removeSelected: "OO님을 인원에서 뺄까요?") */}
                  <Pressable hitSlop={8} onPress={() => onRemove([dancer.id])}>
                    <Text style={styles.removeText}>빼기</Text>
                  </Pressable>
                </View>

                {colorOpenId === dancer.id ? (
                  <View style={styles.swatches}>
                    {DANCER_COLORS.map((c: string) => (
                      <Pressable
                        key={c}
                        style={[styles.swatch, { backgroundColor: c }, dancer.color === c && styles.swatchOn]}
                        onPress={() => {
                          onColor([dancer.id], c);
                          setColorOpenId(null);
                        }}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}

          {freeMembers.length ? <TeamMemberPicker members={freeMembers} query={query} room={room} onAdd={onAddMembers} /> : null}
          <Pressable
            style={[styles.addBtn, freeMembers.length > 0 && styles.addBtnSub, full && { opacity: 0.4 }]}
            disabled={full}
            onPress={() => {
              onClose();
              onAddDancer();
            }}
          >
            <Text style={[styles.addBtnText, freeMembers.length > 0 && { color: colors.text }]}>+ 댄서 추가</Text>
          </Pressable>
          {full ? <Text style={styles.hint}>인원은 {MAX_DANCERS}명까지 넣을 수 있어요.</Text> : null}

          {/* 센터 시간 보기 */}
          {doc.dancers.length > 0 && doc.formations.length > 0 ? (
            <View style={styles.centerBox}>
              <Pressable style={styles.rowBetween} onPress={() => setCenterOpen((v) => !v)}>
                <Text style={styles.centerTitle}>센터 시간 보기</Text>
                <Text style={styles.meta}>{centerOpen ? "접기 ▴" : "펼치기 ▾"}</Text>
              </Pressable>

              {centerOpen && center ? (
                <View style={styles.centerBody}>
                  <Text style={styles.hint}>대형마다 가운데에서 가장 앞에 선 사람을 센터로 세요.</Text>
                  {centerRows.length === 0 ? (
                    <Text style={styles.hint}>아직 센터인 사람이 없어요.</Text>
                  ) : (
                    centerRows.map(({ dancer, ms }) => {
                      const pct = Math.round((ms / Math.max(1, center.totalMs)) * 100);
                      return (
                        <View key={dancer.id} style={styles.statRow}>
                          <View style={[styles.smallDot, { backgroundColor: dancer.color }]} />
                          <Text style={styles.statName} numberOfLines={1}>
                            {dancer.name}
                          </Text>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: dancer.color }]} />
                          </View>
                          <Text style={styles.statVal}>
                            {Math.round(ms / 1000)}초 {pct}%
                          </Text>
                        </View>
                      );
                    })
                  )}

                  <Text style={[styles.meta, { marginTop: 10 }]}>대형별 센터 · 눌러서 바꾸기</Text>
                  {doc.formations.map((f, i) => {
                    const row = center.perFormation[i];
                    const autoName = doc.dancers.find((d) => d.id === row.autoId)?.name ?? "없음";
                    const who = doc.dancers.find((d) => d.id === row.id);
                    return (
                      <Pressable
                        key={f.id ?? i}
                        style={styles.formCenterRow}
                        onPress={(e) => setCenterMenu({ index: i, autoName, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                      >
                        <Text style={styles.formIdx}>{i + 1}</Text>
                        <Text style={styles.formName} numberOfLines={1}>
                          {formationLabel(f, i)}
                        </Text>
                        <Text style={styles.formSec}>{Math.round(row.ms / 1000)}초</Text>
                        <Text style={[styles.formWho, row.manual && { color: colors.accent }]}>
                          {row.manual ? who?.name ?? "—" : `자동 · ${autoName}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
          </SafeAreaView>
        </View>
      </View>
      {centerMenu && doc.formations[centerMenu.index] ? (
        <PopMenu
          x={centerMenu.x}
          y={centerMenu.y}
          label="센터 고르기"
          title={`${formationLabel(doc.formations[centerMenu.index], centerMenu.index)} 센터`}
          onClose={() => setCenterMenu(null)}
          items={[
            { id: null, name: `자동 · ${centerMenu.autoName}` },
            ...doc.dancers.map((d) => ({ id: d.id as string | null, name: d.name })),
          ].map((d) => ({
            key: d.id ?? "auto",
            label: d.name,
            checked: (doc.formations[centerMenu.index].centerId ?? null) === d.id,
            onPress: () => onSetCenter(centerMenu.index, d.id),
          }))}
        />
      ) : null}
    </Modal>
  );
}

const NO_MEMBERS: TeamMember[] = [];

/** 팀원 이름. 못 받아도 댄서는 직접 추가할 수 있으므로 알리지 않는다 */
function useTeamMembers(teamId: string | null): TeamMember[] {
  const [members, setMembers] = useState(NO_MEMBERS);
  useEffect(() => {
    if (!teamId) return undefined;
    let alive = true;
    fetchTeamMembers(teamId)
      .then((list) => alive && setMembers(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [teamId]);
  return members;
}

const styles = StyleSheet.create({
  sheetBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheetPanel: {
    width: "100%",
    height: "82%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.22)",
    marginTop: 8,
  },
  drawerBackdrop: { flex: 1, flexDirection: "row", justifyContent: "flex-start", backgroundColor: "rgba(0,0,0,0.5)" },
  drawerPanel: {
    width: 360,
    height: "100%",
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: "700" },
  count: { color: colors.accent },
  close: { color: colors.textSub, fontSize: 15, fontWeight: "600" },
  body: { padding: 16, gap: 10, paddingBottom: 40 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10 },
  clearBtn: { color: colors.textMuted, fontSize: 14, paddingHorizontal: 4 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  meta: { color: colors.textSub, fontSize: 13 },
  link: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  empty: { color: colors.textMuted, fontSize: 14, paddingVertical: 16, textAlign: "center" },
  rowCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 8,
  },
  rowCardOn: { borderColor: colors.text },
  rowMain: { flexDirection: "row", alignItems: "center", gap: 10 },
  numBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  numBtnOn: { backgroundColor: colors.text },
  numText: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  colorDot: { width: 22, height: 22, borderRadius: 11 },
  nameText: { color: colors.text, fontSize: 15, fontWeight: "600" },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.surface2,
    color: colors.textSub,
    fontSize: 11,
    fontWeight: "600",
  },
  removeText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "transparent" },
  swatchOn: { borderColor: colors.text, transform: [{ scale: 1.1 }] },
  addBtn: {
    backgroundColor: colors.text,
    borderRadius: radius.md,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 4,
  },
  // 팀원 고르기가 있으면 그 버튼이 먼저 보이게
  addBtnSub: { backgroundColor: colors.surface2 },
  addBtnText: { color: colors.bg, fontSize: 15, fontWeight: "700" },
  hint: { color: colors.textMuted, fontSize: 12 },
  centerBox: {
    marginTop: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  centerTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  centerBody: { gap: 8 },
  statRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  smallDot: { width: 9, height: 9, borderRadius: 5 },
  statName: { color: colors.text, fontSize: 13, width: 64 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surface2, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4 },
  statVal: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"], width: 64, textAlign: "right" },
  formCenterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  formIdx: { color: colors.textMuted, fontSize: 12, width: 20, fontVariant: ["tabular-nums"] },
  formName: { color: colors.text, fontSize: 13, flex: 1 },
  formSec: { color: colors.textMuted, fontSize: 12, fontVariant: ["tabular-nums"] },
  formWho: { color: colors.textSub, fontSize: 12, fontWeight: "600" },
});
