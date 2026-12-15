import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ActionSheetIOS, Alert, FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { StagePreview } from "@/components/StagePreview";
import { TextPrompt } from "@/components/TextPrompt";
import { createLocal, deleteLocal, duplicateLocal, listLocal, onLocalChange, type LocalSummary } from "@/local/store";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { TITLE_MAX, createInitialDoc } from "@/model/formationModel";

const LIST_KEY = ["local", "list"];

function uniqueTitle(base: string, list: LocalSummary[]) {
  const taken = new Set(list.map((item) => item.title));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    const name = `${base} ${i}`.slice(0, TITLE_MAX);
    if (!taken.has(name)) return name;
  }
}

/** 새 대형은 4명으로 시작 (웹의 개인 대형처럼 이름은 나중에 바꾼다) */
const STARTER_PEOPLE = [1, 2, 3, 4].map((n) => ({ name: `인원 ${n}` }));

export default function HomeScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  const query = useQuery({ queryKey: LIST_KEY, queryFn: listLocal });
  const list = query.data ?? [];
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: LIST_KEY }), [queryClient]);

  useEffect(() => onLocalChange(() => void refresh()), [refresh]);

  // 편집하고 돌아오면 목록을 새로
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const create = async (title: string) => {
    setCreating(false);
    if (busy) return;
    setBusy(true);
    try {
      const name = (title.trim() || uniqueTitle("새 대형", list)).slice(0, TITLE_MAX);
      const id = await createLocal(createInitialDoc(name, STARTER_PEOPLE));
      void refresh();
      router.push({ pathname: "/choreo/[id]", params: { id } });
    } catch {
      Alert.alert("대형을 만들지 못했어요", "폰 저장 공간을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const remove = (item: LocalSummary) =>
    Alert.alert(`'${item.title}' 삭제`, "이 폰에서 지워지고 되살릴 수 없어요.", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          await deleteLocal(item._id);
          void refresh();
        },
      },
    ]);

  const duplicate = async (item: LocalSummary) => {
    await duplicateLocal(item._id, uniqueTitle(`${item.title} 복사본`.slice(0, TITLE_MAX), list));
    void refresh();
  };

  const openMenu = (item: LocalSummary) => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: item.title, options: ["복사하기", "삭제", "취소"], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
        (i) => {
          if (i === 0) void duplicate(item);
          if (i === 1) remove(item);
        },
      );
    } else {
      Alert.alert(item.title, undefined, [
        { text: "복사하기", onPress: () => void duplicate(item) },
        { text: "삭제", style: "destructive", onPress: () => remove(item) },
        { text: "취소", style: "cancel" },
      ]);
    }
  };

  return (
    <View style={styles.screen}>
      {query.isLoading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={colors.text} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.header}>
              <Text style={styles.title}>내 대형</Text>
              <Pressable onPress={() => setCreating(true)} disabled={busy} hitSlop={8}>
                {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.action}>+ 새 대형</Text>}
              </Pressable>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>아직 대형이 없어요</Text>
              <Pressable style={styles.emptyBtn} onPress={() => setCreating(true)}>
                <Text style={styles.emptyBtnText}>첫 대형 만들기</Text>
              </Pressable>
            </View>
          }
          ListFooterComponent={list.length > 0 ? <Text style={styles.footer}>대형은 이 폰에만 저장돼요. 꾹 누르면 복사 · 삭제</Text> : undefined}
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.surface2 }]}
              onPress={() => router.push({ pathname: "/choreo/[id]", params: { id: item._id } })}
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
                  인원 {item.dancerCount} · 대형 {item.formationCount} · {timeAgo(item.updatedAt)}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
      <TextPrompt
        visible={creating}
        title="새 대형 이름"
        initial={uniqueTitle("새 대형", list)}
        maxLength={TITLE_MAX}
        onCancel={() => setCreating(false)}
        onSubmit={(v) => void create(v)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: 16, paddingBottom: 48 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { color: colors.text, fontSize: 18, fontWeight: "700" },
  action: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  empty: { alignItems: "center", paddingVertical: 48, gap: 16 },
  emptyText: { color: colors.textSub, fontSize: 15 },
  emptyBtn: { backgroundColor: colors.text, borderRadius: radius.md, paddingHorizontal: 20, paddingVertical: 12 },
  emptyBtnText: { color: colors.bg, fontSize: 15, fontWeight: "700" },
  footer: { color: colors.textMuted, fontSize: 12, textAlign: "center", marginTop: 12 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
  },
  thumb: { width: 64, alignItems: "center" },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  cardMeta: { color: colors.textSub, fontSize: 13 },
});
