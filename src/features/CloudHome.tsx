import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, type Account } from "@/api/client";
import type { CloudSummary } from "@/api/choreography";
import { ChoreoList, type CardTag, type ChoreoSection } from "@/components/ChoreoList";
import { HomeHeader, type HomeTabs } from "@/components/HomeHeader";
import { PopMenu, type PopMenuItem } from "@/components/PopMenu";
import { useAuth } from "@/lib/AuthContext";
import { dropKept, fetchCloudList, readCloudList, readKept, sendUnsent, unsentIds, type CloudList } from "@/lib/cloudChoreo";
import { copyInCloud, deleteInCloud, saveToDevice, TRASH_NOTE } from "@/lib/cloudCopy";
import { confirmAsk, tell } from "@/lib/dialogs";
import { listChoreographies, summarize, type ChoreoSummary } from "@/lib/localChoreo";
import { colors, radius } from "@/lib/theme";
import { SETTINGS, useSavedFlag } from "@/lib/useSavedSetting";
import { copyTitle, uniqueTitle } from "@/lib/uniqueTitle";
import { useJob } from "@/lib/useJob";
import { useUpload } from "./useUpload";

const UNSENT: CardTag = { icon: "cloud-offline-outline", text: "저장 대기" };

/** 클라우드에 올린 대형. 여기를 열 때만 로그인과 인터넷이 필요하다 */
export function CloudHome(tabs: HomeTabs) {
  const { user, ready } = useAuth();
  if (!ready) return <ActivityIndicator style={styles.loading} color={colors.text} />;
  return user ? <SignedIn key={user._id} user={user} {...tabs} /> : <SignedOut {...tabs} />;
}

function SignedOut(tabs: HomeTabs) {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <HomeHeader {...tabs} />
      <View style={styles.intro}>
        <Text style={styles.introTitle}>클라우드에 올려 두고 이어서 편집하세요</Text>
        <Text style={styles.introText}>
          기기에서 만든 대형을 올리면 다른 기기에서도 편집하고 재생할 수 있어요. 영상은 올라가지 않고 이 기기에만 남아요.
        </Text>
        <Pressable
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          onPress={() => router.push("/login")}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>로그인</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

/** 보내지 못한 변경이 있는데 서버 목록에는 없는 대형 (그사이 지워졌거나 팀에서 나갔다). 기기에만 남은 것이라 꺼낼 길을 둔다 */
async function findLost(userId: string, list: CloudList, unsent: string[]): Promise<CloudSummary[]> {
  const listed = new Set([...list.personal, ...list.teamDocs].map((item) => item._id));
  const lost = unsent.filter((id) => !listed.has(id));
  const kept = await Promise.all(lost.map((id) => readKept(userId, id).catch(() => null)));
  return lost.flatMap((_id, i) => {
    const doc = kept[i]?.doc;
    return doc ? [summarize({ ...doc, _id, updatedAt: "" })] : [];
  });
}

type Menu = { x: number; y: number; item?: CloudSummary; uploads?: ChoreoSummary[]; account?: boolean };

function SignedIn({ user, tab, onTab }: HomeTabs & { user: Account }) {
  const router = useRouter();
  const { link, unlink, refreshAccount, logout, deleteAccount } = useAuth();
  const [hintOff, setHintOff] = useSavedFlag(SETTINGS.linkHintOff);
  const userId = user._id;
  const [list, setList] = useState<CloudList | null>(null);
  /** 서버에 아직 보내지 못한 변경이 있는 대형 */
  const [unsent, setUnsent] = useState<string[]>([]);
  const [lost, setLost] = useState<CloudSummary[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const { busy, doing, run } = useJob();

  /** 늦게 온 옛 답이 새 목록을 덮지 않게 */
  const turn = useRef(0);
  const load = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    const now = () => mine === turn.current;
    // 새로 받는 동안 지난번 목록을 먼저 보인다
    const last = await readCloudList(userId);
    if (last && now()) setList((shown) => shown ?? last);
    try {
      await sendUnsent(userId);
      const [next] = await Promise.all([fetchCloudList(userId), refreshAccount()]);
      const missing = await findLost(userId, next, await unsentIds(userId));
      if (!now()) return;
      setList(next);
      setLost(missing);
      setProblem(null);
    } catch (error) {
      if (now()) setProblem(errorMessage(error, "목록을 불러오지 못했어요."));
    } finally {
      const waiting = await unsentIds(userId);
      if (now()) {
        setUnsent(waiting);
        setRefreshing(false);
      }
    }
  }, [userId, refreshAccount]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const upload = useUpload(run, load);
  const open = (id: string, mode: "edit" | "play") => router.push({ pathname: "/choreo/[id]", params: { id, mode } });

  const copy = (item: CloudSummary) =>
    run(async () => {
      await copyInCloud(item._id, copyTitle(item.title, list?.personal ?? []));
      await load();
    }, "대형을 복사하지 못했어요.");

  const keep = (item: CloudSummary) =>
    run(
      async () => {
        const { audioProblem } = await saveToDevice(userId, item._id, uniqueTitle(item.title, await listChoreographies()));
        tell("기기에 저장했어요.", audioProblem ? `음원은 받지 못했어요. ${audioProblem}` : undefined);
      },
      "기기에 저장하지 못했어요.",
      `'${item.title}' 받는 중이에요…`,
    );

  /** 서버에 없는 대형의 변경: 기기 대형으로 옮기고 사본은 치운다 */
  const rescue = (item: CloudSummary) =>
    run(async () => {
      await saveToDevice(userId, item._id, uniqueTitle(item.title, await listChoreographies()));
      await dropKept(userId, item._id);
      await load();
      tell("기기에 저장했어요.");
    }, "기기에 저장하지 못했어요.");
  const discard = (item: CloudSummary) =>
    confirmAsk(`'${item.title}' 삭제`, "이 기기에만 남아 있는 변경이라 되살릴 수 없어요.", "삭제", () =>
      void run(async () => {
        await dropKept(userId, item._id);
        await load();
      }, "지우지 못했어요."),
    );

  const remove = (item: CloudSummary) =>
    confirmAsk(
      `'${item.title}' 삭제`,
      TRASH_NOTE,
      "삭제",
      () =>
        void run(async () => {
          await deleteInCloud(userId, item._id);
          await load();
        }, "대형을 지우지 못했어요."),
    );

  const signOut = async () => {
    const waiting = await unsentIds(userId);
    confirmAsk(
      "로그아웃",
      waiting.length
        ? `클라우드에 저장하지 못한 변경이 있는 대형이 ${waiting.length}개예요. 로그아웃하면 그 변경은 사라져요.`
        : "이 기기에 받아 둔 클라우드 대형을 지워요. 클라우드와 기기 탭의 대형은 그대로 있어요.",
      "로그아웃",
      () => void run(logout, "로그아웃하지 못했어요."),
    );
  };

  /** 동아리 웹을 브라우저 창으로 열어 연동한다 */
  const linkClub = () =>
    run(async () => {
      if (!(await link())) return;
      await load();
      tell("동아리 계정과 연동했어요.", "동아리 팀의 대형도 여기에서 볼 수 있어요.");
    }, "동아리 계정과 연동하지 못했어요.");
  const unlinkClub = () =>
    confirmAsk(
      "동아리 계정 연동 풀기",
      "동아리 팀의 대형과 동아리 계정으로 만든 내 대형이 보이지 않아요. 이 계정으로 만든 대형은 그대로 있어요.",
      "연동 풀기",
      () =>
        void run(async () => {
          await unlink();
          await load();
        }, "연동을 풀지 못했어요."),
    );
  const removeAccount = () =>
    confirmAsk(
      "계정 삭제",
      "이 계정으로 클라우드에 만든 내 대형과 음원이 모두 지워지고 되살릴 수 없어요. 기기 탭의 대형과 연동한 동아리 계정은 그대로 있어요.",
      "계정 삭제",
      () =>
        void run(async () => {
          await deleteAccount();
          tell("계정을 지웠어요.");
        }, "계정을 지우지 못했어요."),
    );
  const accountItems: PopMenuItem[] = [
    user.linked
      ? { key: "unlink", icon: "unlink-outline", label: "동아리 계정 연동 풀기", onPress: unlinkClub }
      : { key: "link", icon: "link-outline", label: "동아리 계정 연동하기", onPress: () => void linkClub() },
    { key: "logout", icon: "log-out-outline", label: "로그아웃", onPress: () => void signOut() },
    { key: "delete", icon: "trash-outline", label: "계정 삭제", danger: true, onPress: removeAccount },
  ];

  const openUploads = async (x: number, y: number) => {
    const uploads = await listChoreographies().catch(() => []);
    if (uploads.length) setMenu({ x, y, uploads });
    else tell("올릴 대형이 없어요.", "기기 탭에서 대형을 먼저 만들어 주세요.");
  };

  const teamOf = (item: CloudSummary) => list?.teams.find((team) => team._id === item.teamId);
  const cardItems = (item: CloudSummary): PopMenuItem[] => {
    if (lost.includes(item)) {
      return [
        { key: "keep", icon: "download-outline", label: "기기에 저장", onPress: () => void rescue(item) },
        { key: "delete", icon: "trash-outline", label: "삭제", danger: true, onPress: () => discard(item) },
      ];
    }
    const inTeam = Boolean(item.teamId);
    return [
      { key: "play", icon: "play", label: "재생", onPress: () => open(item._id, "play") },
      { key: "copy", icon: "copy-outline", label: inTeam ? "내 대형으로 복사" : "복사", onPress: () => void copy(item) },
      { key: "keep", icon: "download-outline", label: "기기에 저장", onPress: () => void keep(item) },
      ...(!inTeam || teamOf(item)?.canEdit
        ? [{ key: "delete", icon: "trash-outline" as const, label: "삭제", danger: true, onPress: () => remove(item) }]
        : []),
    ];
  };

  const sections: ChoreoSection<CloudSummary>[] = list
    ? [
        ...(lost.length
          ? [{ key: "lost", title: "클라우드에 없는 대형", note: "기기에만 변경이 남음", items: lost, empty: "" }]
          : []),
        { key: "personal", title: "내 대형", items: list.personal, empty: "아직 올린 대형이 없어요" },
        ...list.teams.map((team) => ({
          key: team._id,
          title: team.name,
          color: team.teamColor,
          note: team.canEdit ? undefined : "보기 전용",
          items: list.teamDocs.filter((item) => item.teamId === team._id),
          empty: "아직 팀 대형이 없어요",
        })),
      ]
    : [];

  return (
    <>
      <ChoreoList
        sections={sections}
        header={
          <HomeHeader
            tab={tab}
            onTab={onTab}
            busy={busy}
            doing={doing}
            action={{
              icon: "cloud-upload-outline",
              text: "올리기",
              label: "기기 대형을 클라우드에 올리기",
              onPress: (e) => void openUploads(e.nativeEvent.pageX, e.nativeEvent.pageY),
            }}
          >
            <View style={styles.account}>
              <Pressable
                style={({ pressed }) => [styles.accountButton, pressed && styles.pressed]}
                onPress={(e) => setMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, account: true })}
                disabled={busy}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`${user.name} 계정 메뉴`}
              >
                <Ionicons name="person-circle-outline" size={18} color={colors.textSub} />
                <Text style={styles.accountName} numberOfLines={1}>
                  {user.linked ? `${user.name} · 동아리 계정 연동됨` : user.name}
                </Text>
                <Ionicons name="chevron-down" size={14} color={colors.textSub} />
              </Pressable>
            </View>
            {!user.linked && !hintOff ? (
              <View style={styles.hint}>
                <Text style={styles.hintText}>
                  동아리 계정이 있나요? 연동하면 동아리 팀의 대형도 여기에서 볼 수 있어요.
                </Text>
                <View style={styles.hintButtons}>
                  <Pressable onPress={() => setHintOff(true)} hitSlop={10} accessibilityRole="button">
                    <Text style={styles.later}>나중에</Text>
                  </Pressable>
                  <Pressable onPress={() => void linkClub()} disabled={busy} hitSlop={10} accessibilityRole="button">
                    <Text style={styles.retry}>연동하기</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {problem ? (
              <View style={styles.problem}>
                <Text style={styles.problemText} accessibilityRole="alert">
                  {problem}
                  {list ? " 지난번에 받은 목록을 보여 드려요." : ""}
                </Text>
                <Pressable onPress={() => void load()} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.retry}>다시 시도</Text>
                </Pressable>
              </View>
            ) : null}
            {!list && !problem ? (
              <View style={styles.waiting}>
                <ActivityIndicator color={colors.text} />
                <Text style={styles.waitingText}>한동안 쓰지 않은 서버는 깨어나는 데 1분쯤 걸릴 수 있어요.</Text>
              </View>
            ) : null}
          </HomeHeader>
        }
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          void load();
        }}
        onOpen={(item, mode) => open(item._id, mode)}
        onMenu={(item, x, y) => setMenu({ item, x, y })}
        tag={(item) => (unsent.includes(item._id) ? UNSENT : null)}
      />

      {menu ? (
        <PopMenu
          x={menu.x}
          y={menu.y}
          label={menu.account ? "계정 메뉴" : menu.item ? `${menu.item.title} 메뉴` : "올릴 대형 고르기"}
          title={menu.account ? user.email || user.name : (menu.item?.title ?? "올릴 대형 고르기")}
          onClose={() => setMenu(null)}
          items={
            menu.account
              ? accountItems
              : menu.item
                ? cardItems(menu.item)
                : (menu.uploads ?? []).map((item) => ({ key: item._id, label: item.title, onPress: () => void upload(item) }))
          }
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 48 },
  page: { width: "100%", maxWidth: 960, alignSelf: "center", padding: 16 },
  pressed: { opacity: 0.7 },
  intro: { alignItems: "center", gap: 10, paddingVertical: 32, paddingHorizontal: 20, borderRadius: radius.lg, backgroundColor: "rgba(236,236,238,0.04)" },
  introTitle: { color: colors.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  introText: { maxWidth: 420, color: colors.textSub, fontSize: 14, lineHeight: 21, textAlign: "center" },
  primary: { marginTop: 8, minWidth: 140, height: 44, paddingHorizontal: 24, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.text },
  primaryText: { color: colors.bg, fontSize: 15, fontWeight: "700" },
  account: { flexDirection: "row" },
  accountButton: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  accountName: { flexShrink: 1, color: colors.textSub, fontSize: 13 },
  hint: { gap: 10, marginTop: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.surface },
  hintText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  hintButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 20 },
  later: { color: colors.textSub, fontSize: 13 },
  problem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  problemText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 19 },
  retry: { color: colors.text, fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
  waiting: { alignItems: "center", gap: 12, marginTop: 40 },
  waitingText: { color: colors.textSub, fontSize: 13, textAlign: "center" },
});
