import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchTrash, purgeChoreography, restoreChoreography, setTrashDays, type Trash, type TrashedItem } from "@/api/choreography";
import { errorMessage } from "@/api/client";
import { Jelly } from "@/components/Jelly";
import { ListNotice } from "@/components/ListNotice";
import { PopMenu } from "@/components/PopMenu";
import { useAuth } from "@/lib/account/AuthContext";
import { removalsDone } from "@/lib/cloud/cloudList";
import { confirmRemove } from "@/lib/dialogs";
import { useJob } from "@/lib/hooks/useJob";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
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
      // 목록에서 방금 지운 대형도 들어 있게
      await removalsDone();
      const next = await fetchTrash();
      if (mine !== turn.current) return;
      setTrash(next);
      setProblem(null);
    } catch (error) {
      if (mine === turn.current) setProblem(errorMessage(error, t("휴지통을 불러오지 못했어요.")));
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

  const restore = (item: TrashedItem) => change(() => restoreChoreography(item._id), t("되살리지 못했어요."));
  const purge = (item: TrashedItem) =>
    confirmRemove(
      t("'{title}' 완전 삭제", { title: item.title }),
      t("음원까지 모두 지워지고 되돌릴 수 없어요."),
      t("완전 삭제"),
      () => void change(() => purgeChoreography(item._id), t("완전히 지우지 못했어요.")),
    );

  const sections: Section[] = trash
    ? [
        { key: "personal", title: t("내 대형"), canSetDays: true, ...trash.personal },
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
          <ListNotice icon="person-circle-outline" text={t("로그인이 필요해요")} button={t("로그인")} onPress={() => router.push("/login")} />
        ) : (
          <>
            {problem ? (
              <ListNotice
                text={problem}
                button={t("다시 시도")}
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
                <View style={styles.group}>
                  {section.items.length === 0 ? <Text style={styles.empty}>{t("비어 있어요")}</Text> : null}
                  {section.items.map((item, i) => (
                    <View key={item._id} style={[styles.item, i > 0 && styles.line]}>
                      <View style={styles.body}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.title || t("제목 없음")}
                        </Text>
                        <Text style={styles.meta} numberOfLines={2}>
                          {[leftText(item.purgeAt), deletedText(item.deletedAt, item.deletedByName)].filter(Boolean).join(" · ")}
                        </Text>
                      </View>
                      <Jelly
                        feel="chip"
                        style={styles.restore}
                        onPress={() => void restore(item)}
                        disabled={busy}
                        dim={busy}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={t("{title} 되살리기", { title: item.title })}
                      >
                        <Text style={styles.restoreText}>{t("되살리기")}</Text>
                      </Jelly>
                      <Jelly
                        feel="icon"
                        style={styles.purge}
                        onPress={() => purge(item)}
                        disabled={busy}
                        dim={busy}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel={t("{title} 완전 삭제", { title: item.title })}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </Jelly>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {daysMenu ? (
        <PopMenu
          jelly
          x={daysMenu.x}
          y={daysMenu.y}
          label={t("보관 기간")}
          title={t("{title} 보관 기간", { title: daysMenu.section.title })}
          onClose={() => setDaysMenu(null)}
          items={(trash?.dayOptions ?? []).map((days) => ({
            key: String(days),
            label: t("{n}일", { n: days }),
            checked: days === daysMenu.section.days,
            onPress: () => {
              if (days !== daysMenu.section.days) {
                void change(() => setTrashDays(days, daysMenu.section.teamId), t("보관 기간을 바꾸지 못했어요."));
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
  if (!section.canSetDays) return <Text style={[styles.days, styles.daysText]}>{t("보관 {n}일", { n: section.days })}</Text>;
  return (
    <Jelly
      feel="chip"
      style={styles.days}
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={t("{title} 보관 기간 {n}일", { title: section.title, n: section.days })}
    >
      <Text style={styles.daysText}>{t("보관 {n}일", { n: section.days })}</Text>
      <Ionicons name="chevron-down" size={13} color={colors.textSub} />
    </Jelly>
  );
}

const PAD = 16;

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 720, alignSelf: "center", paddingTop: 4 },
  loading: { marginTop: 48 },
  section: { marginBottom: 24, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  title: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  days: { flexShrink: 0, marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 4 },
  daysText: { color: colors.textSub, fontSize: 13 },
  group: { borderRadius: radius.lg, backgroundColor: colors.surface },
  empty: { paddingVertical: 24, color: colors.textSub, fontSize: 14, textAlign: "center" },
  item: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 64, paddingVertical: 10, paddingLeft: 16, paddingRight: 8 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSub },
  body: { flex: 1, minWidth: 0, gap: 3, marginRight: 8 },
  name: { color: colors.text, fontSize: 15, fontWeight: "600" },
  meta: { color: colors.textSub, fontSize: 12, lineHeight: 17 },
  restore: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.surface2 },
  restoreText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  purge: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
});
