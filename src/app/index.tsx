import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StagePreview } from "@/components/StagePreview";
import {
  createChoreography,
  deleteChoreography,
  getChoreography,
  listChoreographies,
  type ChoreoSummary,
} from "@/lib/localChoreo";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { TITLE_MAX, createInitialDoc } from "@/model/formationModel";

function uniqueTitle(base: string, list: ChoreoSummary[]) {
  const taken = new Set(list.map((item) => item.title));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    const name = `${base} ${i}`.slice(0, TITLE_MAX);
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

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const title = uniqueTitle("새 대형", items);
      const people = Array.from({ length: 4 }, () => ({}));
      const created = await createChoreography(createInitialDoc(title, people));
      router.push({ pathname: "/choreo/[id]", params: { id: created._id, mode: "edit" } });
    } catch {
      Alert.alert("대형을 만들지 못했어요", "잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const openMenu = (item: ChoreoSummary) => {
    Alert.alert(item.title, undefined, [
      {
        text: "재생 모드로 열기",
        onPress: () => router.push({ pathname: "/choreo/[id]", params: { id: item._id, mode: "play" } }),
      },
      {
        text: "복사",
        onPress: async () => {
          const full = await getChoreography(item._id);
          if (!full) return;
          const copyTitle = uniqueTitle(`${item.title} 복사본`.slice(0, TITLE_MAX), items);
          await createChoreography({ ...full, title: copyTitle });
          void load(false);
        },
      },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => {
          Alert.alert(`'${item.title}' 삭제`, "기기에서 바로 삭제돼요.", [
            { text: "취소", style: "cancel" },
            {
              text: "삭제",
              style: "destructive",
              onPress: async () => {
                await deleteChoreography(item._id);
                void load(false);
              },
            },
          ]);
        },
      },
      { text: "닫기", style: "cancel" },
    ]);
  };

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
          contentContainerStyle={[styles.list, { paddingLeft: LIST_PAD + insets.left, paddingRight: LIST_PAD + insets.right }]}
          columnWrapperStyle={cols > 1 ? styles.colWrap : undefined}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.text} />}
          ListHeaderComponent={
            <>
              {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>내 대형</Text>
                <Pressable style={styles.addBtn} onPress={() => void create()} disabled={busy} hitSlop={8}>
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
                onPress={() => router.push({ pathname: "/choreo/[id]", params: { id: item._id, mode: "edit" } })}
                onLongPress={() => openMenu(item)}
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
                onPress={() => router.push({ pathname: "/choreo/[id]", params: { id: item._id, mode: "play" } })}
                hitSlop={6}
              >
                <Ionicons name="play" size={15} color={colors.text} />
              </Pressable>
              <Pressable style={styles.cardActionBtn} onPress={() => openMenu(item)} hitSlop={6}>
                <Ionicons name="ellipsis-horizontal" size={16} color={colors.textSub} />
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}

const LIST_PAD = 16;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
    padding: LIST_PAD,
    paddingBottom: 48,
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
