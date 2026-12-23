import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/api/client";
import { fetchBlocks, unblock, type Blocked } from "@/api/moderation";
import { Notice, TextButton } from "@/components/ListParts";
import { useAuth } from "@/lib/AuthContext";
import { colors, radius } from "@/lib/theme";
import { useJob } from "@/lib/useJob";

/** 댓글에서 차단한 사람: 보고 풀기 (웹 FormationBlocks.jsx 와 같은 것) */
export function BlocksScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, ready } = useAuth();
  const signedIn = Boolean(user);
  const [blocks, setBlocks] = useState<Blocked[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, run } = useJob();

  const load = useCallback(async () => {
    setProblem(null);
    try {
      setBlocks(await fetchBlocks());
    } catch (error) {
      setProblem(errorMessage(error, "차단한 사람을 불러오지 못했어요."));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (signedIn) void load();
    }, [signedIn, load]),
  );

  const release = (block: Blocked) =>
    run(async () => {
      await unblock(block._id);
      setBlocks((now) => now?.filter((b) => b._id !== block._id) ?? null);
    }, "차단을 풀지 못했어요.");

  if (ready && !signedIn) {
    return (
      <View style={styles.page}>
        <Notice text="로그인하면 차단한 사람을 볼 수 있어요." button="로그인" onPress={() => router.push("/login")} />
      </View>
    );
  }
  return (
    <ScrollView
      contentContainerStyle={[
        styles.page,
        { paddingLeft: PAD + insets.left, paddingRight: PAD + insets.right, paddingBottom: 48 + insets.bottom },
      ]}
    >
      <Text style={styles.hint}>차단한 사람의 댓글은 나에게 보이지 않아요. 그 사람은 내 대형에 댓글을 남길 수 없어요.</Text>
      {problem ? <Notice text={problem} button="다시 시도" onPress={() => void load()} /> : null}
      {!blocks && !problem ? <ActivityIndicator style={styles.loading} color={colors.text} /> : null}
      {blocks?.length === 0 ? <Text style={styles.empty}>차단한 사람이 없어요</Text> : null}
      {blocks?.map((block) => (
        <View key={block._id} style={styles.card}>
          <Text style={styles.name} numberOfLines={1}>
            {block.name}
          </Text>
          <TextButton text="차단 풀기" label={`${block.name} 차단 풀기`} disabled={busy} onPress={() => void release(block)} />
        </View>
      ))}
    </ScrollView>
  );
}

const PAD = 16;

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 720, alignSelf: "center", padding: PAD, gap: 10 },
  hint: { color: colors.textSub, fontSize: 13, lineHeight: 19 },
  loading: { marginTop: 48 },
  empty: { marginTop: 48, color: colors.textSub, fontSize: 14, textAlign: "center" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  name: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "600" },
});
