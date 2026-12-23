import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchTrash, purgeChoreography, restoreChoreography, setTrashDays, type Trash, type TrashedItem } from "@/api/choreography";
import { errorMessage } from "@/api/client";
import { PopMenu } from "@/components/PopMenu";
import { useAuth } from "@/lib/AuthContext";
import { confirmAsk } from "@/lib/dialogs";
import { colors, radius } from "@/lib/theme";
import { useJob } from "@/lib/useJob";
import { deletedText, leftText } from "@/model/trash";

type Section = { key: string; teamId?: string; title: string; color?: string | null; days: number; canSetDays: boolean; items: TrashedItem[] };

/** 클라우드에서 지운 대형: 되살리기 · 완전 삭제 · 보관 기간 (웹 FormationTrash.jsx 이식) */
export function TrashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, ready } = useAuth();
  const signedIn = Boolean(user);
  const [trash, setTrash] = useState<Trash | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [daysMenu, setDaysMenu] = useState<{ section: Section; x: number; y: number } | null>(null);
  const { busy, run } = useJob();

  /** 늦게 온 옛 답이 새 목록을 덮지 않게 */
  const turn = useRef(0);
  const load = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    try {
      const next = await fetchTrash();
      if (mine !== turn.current) return;
      setTrash(next);
      setProblem(null);
    } catch (error) {
      if (mine === turn.current) setProblem(errorMessage(error, "휴지통을 불러오지 못했어요."));
    } finally {
      if (mine === turn.current) setRefreshing(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (signedIn) void load();
    }, [signedIn, load]),
  );

  /** 안 됐으면 그사이 다른 곳에서 바뀐 것일 수 있어, 되든 안 되든 목록을 새로 받는다 */
  const change = (work: () => Promise<void>, failText: string) =>
    run(async () => {
      try {
        await work();
      } finally {
        await load();
      }
    }, failText);

  const restore = (item: TrashedItem) => change(() => restoreChoreography(item._id), "되살리지 못했어요.");
  const purge = (item: TrashedItem) =>
    confirmAsk(
      `'${item.title}' 완전 삭제`,
      "음원과 댓글까지 모두 지워지고 되돌릴 수 없어요.",
      "완전 삭제",
      () => void change(() => purgeChoreography(item._id), "완전히 지우지 못했어요."),
    );

  const sections: Section[] = trash
    ? [
        { key: "personal", title: "내 대형", canSetDays: true, ...trash.personal },
        ...trash.teams.map((team) => ({
          key: team._id,
          teamId: team._id,
          title: team.name,
          color: team.teamColor,
          days: team.days,
          canSetDays: team.canSetDays,
          items: team.items,
        })),
      ]
    : [];

  return (
    <>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingLeft: PAD + insets.left, paddingRight: PAD + insets.right, paddingBottom: 48 + insets.bottom },
        ]}
        refreshControl={
          signedIn ? (
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.text}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
            />
          ) : undefined
        }
      >
        {ready && !signedIn ? (
          <Notice text="로그인하면 클라우드에서 지운 대형을 볼 수 있어요." button="로그인" onPress={() => router.push("/login")} />
        ) : (
          <>
            <Text style={styles.hint}>클라우드에서 지운 대형은 보관 기간 동안 여기에 있다가 자동으로 완전히 지워져요.</Text>
            {problem ? (
              <Notice
                text={problem}
                button="다시 시도"
                onPress={() => {
                  setProblem(null);
                  void load();
                }}
              />
            ) : null}
            {!trash && !problem ? <ActivityIndicator style={styles.loading} color={colors.text} /> : null}
            {sections.map((section) => (
              <View key={section.key} style={styles.section}>
                <View style={styles.head}>
                  {section.color ? <View style={[styles.dot, { backgroundColor: section.color }]} /> : null}
                  <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                    {section.title}
                  </Text>
                  <DaysButton
                    section={section}
                    disabled={busy}
                    onPress={(e) => setDaysMenu({ section, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                  />
                </View>
                {section.items.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.empty}>비어 있어요</Text>
                  </View>
                ) : (
                  section.items.map((item) => (
                    <View key={item._id} style={styles.card}>
                      <Text style={styles.name} numberOfLines={1}>
                        {item.title || "제목 없음"}
                      </Text>
                      <Text style={styles.meta}>
                        대형 {item.formationCount}개 · {deletedText(item.deletedAt, item.deletedByName)}
                      </Text>
                      <View style={styles.foot}>
                        <Text style={styles.left}>{leftText(item.purgeAt)}</Text>
                        <TextButton text="되살리기" label={`${item.title} 되살리기`} disabled={busy} onPress={() => void restore(item)} />
                        <TextButton danger text="완전 삭제" label={`${item.title} 완전 삭제`} disabled={busy} onPress={() => purge(item)} />
                      </View>
                    </View>
                  ))
                )}
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {daysMenu ? (
        <PopMenu
          x={daysMenu.x}
          y={daysMenu.y}
          label="보관 기간"
          title={`${daysMenu.section.title} 보관 기간`}
          onClose={() => setDaysMenu(null)}
          items={(trash?.dayOptions ?? []).map((days) => ({
            key: String(days),
            label: `${days}일`,
            checked: days === daysMenu.section.days,
            onPress: () => {
              if (days !== daysMenu.section.days) {
                void change(() => setTrashDays(days, daysMenu.section.teamId), "보관 기간을 바꾸지 못했어요.");
              }
            },
          }))}
        />
      ) : null}
    </>
  );
}

function DaysButton({ section, disabled, onPress }: { section: Section; disabled: boolean; onPress: (e: GestureResponderEvent) => void }) {
  // 팀 휴지통의 기간은 팀을 맡은 사람만 바꾼다
  if (!section.canSetDays) return <Text style={[styles.days, styles.daysText]}>보관 {section.days}일</Text>;
  return (
    <Pressable
      style={({ pressed }) => [styles.days, pressed && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`${section.title} 보관 기간 ${section.days}일`}
    >
      <Text style={styles.daysText}>보관 {section.days}일</Text>
      <Ionicons name="chevron-down" size={13} color={colors.textSub} />
    </Pressable>
  );
}

function TextButton({ text, label, danger = false, disabled, onPress }: { text: string; label: string; danger?: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.buttonText, danger && { color: colors.danger }]}>{text}</Text>
    </Pressable>
  );
}

function Notice({ text, button, onPress }: { text: string; button: string; onPress: () => void }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText} accessibilityRole="alert">
        {text}
      </Text>
      <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button">
        <Text style={styles.noticeButton}>{button}</Text>
      </Pressable>
    </View>
  );
}

const PAD = 16;

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 720, alignSelf: "center", padding: PAD },
  pressed: { opacity: 0.5 },
  hint: { color: colors.textSub, fontSize: 13, lineHeight: 19 },
  loading: { marginTop: 48 },
  section: { marginTop: 22, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  title: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  days: { flexShrink: 0, marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 4 },
  daysText: { color: colors.textSub, fontSize: 13 },
  emptyBox: { paddingVertical: 24, borderRadius: radius.lg, alignItems: "center", backgroundColor: "rgba(236,236,238,0.04)" },
  empty: { color: colors.textSub, fontSize: 14 },
  card: { gap: 4, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.surface },
  name: { color: colors.text, fontSize: 15, fontWeight: "600" },
  meta: { color: colors.textSub, fontSize: 12 },
  foot: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  left: { flex: 1, color: colors.textSub, fontSize: 12 },
  button: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center", backgroundColor: "rgba(236,236,238,0.08)" },
  buttonText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  noticeText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 19 },
  noticeButton: { color: colors.text, fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
});
