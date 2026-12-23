import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PopMenu } from "@/components/PopMenu";
import { StagePreview } from "@/components/StagePreview";
import { confirmAsk, tell } from "@/lib/dialogs";
import {
  copyChoreography,
  createChoreography,
  deleteChoreography,
  listChoreographies,
  type ChoreoSummary,
} from "@/lib/localChoreo";
import { pickShareFile } from "@/lib/pickShareFile";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { TITLE_MAX, createInitialDoc } from "@/model/formationModel";
import { parseShareFile } from "@/model/formationShare";

function uniqueTitle(base: string, list: ChoreoSummary[]) {
  const taken = new Set(list.map((item) => item.title));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    // 번호 자리를 남기고 줄인다 (이름이 이미 최대 길이면 번호가 잘려 끝나지 않는다)
    const no = ` ${i}`;
    const name = base.slice(0, TITLE_MAX - no.length) + no;
    if (!taken.has(name)) return name;
  }
}

/** 웹 PersonalFormations.jsx + FormationApp.css(720px+ 2열 그리드) 그대로 이식 */
export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cols = width >= 720 ? 2 : 1;
  // 폰 가로에서 노치가 카드 왼쪽 · 오른쪽을 가리지 않게
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<ChoreoSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 새 대형 메뉴 · 카드 메뉴: 누른 자리
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [cardMenu, setCardMenu] = useState<{ item: ChoreoSummary; x: number; y: number } | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      setLoadError(null);
      setItems(await listChoreographies());
    } catch {
      setLoadError("목록을 불러오지 못했어요.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load]),
  );

  /** 하는 동안 버튼을 잠그고, 안 되면 알린다 */
  const run = async (job: () => Promise<void>, failText: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } catch (err) {
      tell((err instanceof Error && err.message) || failText);
    } finally {
      setBusy(false);
    }
  };
  const open = (id: string, mode: "edit" | "play") => router.push({ pathname: "/choreo/[id]", params: { id, mode } });

  const create = () =>
    run(async () => {
      const people = Array.from({ length: 4 }, () => ({}));
      const created = await createChoreography(createInitialDoc(uniqueTitle("새 대형", items), people));
      open(created._id, "edit");
    }, "대형을 만들지 못했어요.");

  // 다른 팀에서 내보낸 데이터 파일로 새 안무 만들기 (웹 TeamFormationTab handleImport)
  const importFile = () =>
    run(async () => {
      const text = await pickShareFile();
      if (text == null) return;
      const source = parseShareFile(text);
      const created = await createChoreography({ ...source, title: uniqueTitle(source.title, items) });
      open(created._id, "edit");
    }, "파일을 가져오지 못했어요.");

  const copy = (item: ChoreoSummary) =>
    run(async () => {
      await copyChoreography(item._id, uniqueTitle(`${item.title} 복사본`.slice(0, TITLE_MAX), items));
      await load(false);
    }, "대형을 복사하지 못했어요.");

  const remove = (item: ChoreoSummary) =>
    confirmAsk(`'${item.title}' 삭제`, "기기에서 바로 삭제돼요. 저장한 버전도 함께 지워져요.", "삭제", () =>
      void run(async () => {
        await deleteChoreography(item._id);
        await load(false);
      }, "대형을 지우지 못했어요."),
    );

  return (
    <View style={styles.screen}>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={colors.text} />
      ) : (
        <FlatList
          key={`cols-${cols}`}
          data={items}
          numColumns={cols}
          keyExtractor={(item) => item._id}
          contentContainerStyle={[
            styles.list,
            { paddingLeft: LIST_PAD + insets.left, paddingRight: LIST_PAD + insets.right, paddingBottom: LIST_BOTTOM + insets.bottom },
          ]}
          columnWrapperStyle={cols > 1 ? styles.colWrap : undefined}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.text} />}
          ListHeaderComponent={
            <>
              {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>내 대형</Text>
                <Pressable
                  style={styles.addBtn}
                  onPress={(e) => setAddMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                  disabled={busy}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="새 대형 추가"
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={colors.bg} />
                  ) : (
                    <>
                      <Ionicons name="add" size={16} color={colors.bg} />
                      <Text style={styles.addBtnText}>새 대형</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </>
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>아직 대형이 없어요</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, cols > 1 && styles.cardGrid]}>
              <Pressable
                style={({ pressed }) => [styles.cardOpen, pressed && { opacity: 0.7 }]}
                onPress={() => open(item._id, "edit")}
                onLongPress={(e) => setCardMenu({ item, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
              >
                <View style={styles.thumb}>
                  <StagePreview preview={item.preview} />
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardMeta}>
                    인원 {item.dancerCount} · 대형 {item.formationCount}
                    {item.updatedAt ? ` · ${timeAgo(item.updatedAt)}` : ""}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                style={styles.cardActionBtn}
                onPress={() => open(item._id, "play")}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${item.title} 재생`}
              >
                <Ionicons name="play" size={15} color={colors.text} />
              </Pressable>
              <Pressable
                style={styles.cardActionBtn}
                onPress={(e) => setCardMenu({ item, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${item.title} 메뉴`}
              >
                <Ionicons name="ellipsis-horizontal" size={16} color={colors.textSub} />
              </Pressable>
            </View>
          )}
        />
      )}

      {addMenu ? (
        <PopMenu
          {...addMenu}
          label="새 대형"
          onClose={() => setAddMenu(null)}
          items={[
            { key: "new", icon: "add", label: "빈 대형으로 시작", onPress: () => void create() },
            { key: "import", icon: "document-attach-outline", label: "파일에서 가져오기", onPress: () => void importFile() },
          ]}
        />
      ) : null}
      {cardMenu ? (
        <PopMenu
          x={cardMenu.x}
          y={cardMenu.y}
          label={`${cardMenu.item.title} 메뉴`}
          title={cardMenu.item.title}
          onClose={() => setCardMenu(null)}
          items={[
            { key: "play", icon: "play", label: "재생", onPress: () => open(cardMenu.item._id, "play") },
            { key: "copy", icon: "copy-outline", label: "복사", onPress: () => void copy(cardMenu.item) },
            { key: "delete", icon: "trash-outline", label: "삭제", danger: true, onPress: () => remove(cardMenu.item) },
          ]}
        />
      ) : null}
    </View>
  );
}

const LIST_PAD = 16;
const LIST_BOTTOM = 48;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
    padding: LIST_PAD,
  },
  colWrap: { gap: 10 },
  error: { color: colors.danger, marginBottom: 12 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 14,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "700" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  addBtnText: { color: colors.bg, fontSize: 13, fontWeight: "700" },
  emptyBox: {
    backgroundColor: "rgba(236,236,238,0.04)",
    borderRadius: radius.lg,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  empty: { color: colors.textSub, fontSize: 14 },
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
  cardGrid: { flex: 1 },
  cardOpen: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 64, alignItems: "center" },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  cardMeta: { color: colors.textSub, fontSize: 12 },
  cardActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
