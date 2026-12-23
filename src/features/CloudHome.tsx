import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, type Account } from "@/api/client";
import { shareChoreography, type CloudSummary, type TeamSummary } from "@/api/choreography";
import { ChoreoList, type CardTag, type ChoreoSection } from "@/components/ChoreoList";
import { HomeHeader, type HomeTabs } from "@/components/HomeHeader";
import { PopMenu, type PopMenuItem } from "@/components/PopMenu";
import { useAuth } from "@/lib/AuthContext";
import { dropKept, fetchCloudList, readCloudList, readKept, sendUnsent, unsentIds, type CloudList } from "@/lib/cloudChoreo";
import { copyInCloud, createTeamChoreography, deleteInCloud, saveToDevice, trashNote } from "@/lib/cloudCopy";
import { askChoice, confirmAsk, tell } from "@/lib/dialogs";
import { listChoreographies, summarize, type ChoreoSummary } from "@/lib/localChoreo";
import { getStageVideo } from "@/lib/localVideo";
import { sendLink } from "@/lib/shareLink";
import { colors, radius } from "@/lib/theme";
import { SETTINGS, useSavedFlag } from "@/lib/useSavedSetting";
import { copyTitle, uniqueTitle } from "@/lib/uniqueTitle";
import { useJob } from "@/lib/useJob";
import { useAccountMenu } from "./useAccountMenu";
import { useUpload } from "./useUpload";

const UNSENT: CardTag = { icon: "cloud-offline-outline", text: "저장 대기" };
const SHARED: CardTag = { icon: "link-outline", text: "링크 공유 중" };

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

type Menu = { x: number; y: number } & (
  | { kind: "card"; item: CloudSummary }
  /** 팀 대형으로 복사할 팀 고르기 */
  | { kind: "team"; item: CloudSummary }
  | { kind: "upload"; uploads: ChoreoSummary[] }
  | { kind: "account" }
);

function SignedIn({ user, tab, onTab }: HomeTabs & { user: Account }) {
  const router = useRouter();
  const { refreshAccount } = useAuth();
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

  const { items: accountItems, linkClub } = useAccountMenu(user, run, load);

  const teamOf = (item: CloudSummary) => list?.teams.find((team) => team._id === item.teamId);
  const docsOf = (teamId: string) => list?.teamDocs.filter((item) => item.teamId === teamId) ?? [];
  const editableTeams = list?.teams.filter((team) => team.canEdit) ?? [];

  const createIn = (team: TeamSummary) =>
    run(async () => {
      open(await createTeamChoreography(team._id, uniqueTitle("새 대형", docsOf(team._id))), "edit");
    }, "대형을 만들지 못했어요.");

  /** 내 대형으로 복사 */
  const copy = (item: CloudSummary) =>
    run(async () => {
      await copyInCloud(item._id, copyTitle(item.title, list?.personal ?? []));
      await load();
    }, "대형을 복사하지 못했어요.");
  const copyToTeam = (item: CloudSummary, team: TeamSummary) =>
    run(async () => {
      const inTeam = docsOf(team._id);
      const same = item.teamId === team._id;
      await copyInCloud(item._id, same ? copyTitle(item.title, inTeam) : uniqueTitle(item.title, inTeam), team._id);
      await load();
      if (!same) tell(`'${team.name}' 팀 대형으로 복사했어요.`);
    }, "팀 대형으로 복사하지 못했어요.");

  const startShare = (item: CloudSummary) =>
    askChoice(
      `'${item.title}' 링크로 공유`,
      "링크를 받은 사람은 로그인하면 웹에서 이 대형을 보고 댓글을 남길 수 있어요. 고칠 수는 없어요. 영상은 이 기기에서만 보여요.",
      [
        {
          text: "링크 보내기",
          onPress: () =>
            void run(async () => {
              const url = await shareChoreography(item._id, true);
              await load();
              if (url) await sendLink(item.title, url);
              else tell("링크를 만들지 못했어요.", "잠시 뒤 다시 해 주세요.");
            }, "링크로 공유하지 못했어요."),
        },
        { text: "취소", cancel: true },
      ],
    );
  const stopShare = (item: CloudSummary) =>
    confirmAsk(`'${item.title}' 링크 공유 끄기`, "보낸 링크로는 더 볼 수 없어요. 다시 공유하면 새 링크가 만들어져요.", "공유 끄기", () =>
      void run(async () => {
        await shareChoreography(item._id, false);
        await load();
      }, "링크 공유를 끄지 못했어요."),
    );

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

  const remove = async (item: CloudSummary) => {
    const hasVideo = Boolean(await getStageVideo(item._id).catch(() => null));
    confirmAsk(
      `'${item.title}' 삭제`,
      trashNote(hasVideo),
      "삭제",
      () =>
        void run(async () => {
          await deleteInCloud(userId, item._id);
          await load();
        }, "대형을 지우지 못했어요."),
    );
  };

  const openUploads = async (x: number, y: number) => {
    const uploads = await listChoreographies().catch(() => []);
    if (uploads.length) setMenu({ kind: "upload", x, y, uploads });
    else tell("올릴 대형이 없어요.", "기기 탭에서 대형을 먼저 만들어 주세요.");
  };

  const cardItems = (item: CloudSummary, at: { x: number; y: number }): PopMenuItem[] => {
    const save: PopMenuItem = { key: "keep", icon: "download-outline", label: "기기에 저장", onPress: () => void keep(item) };
    const drop: PopMenuItem = { key: "delete", icon: "trash-outline", label: "삭제", danger: true, onPress: () => void remove(item) };
    if (lost.includes(item)) {
      return [
        { ...save, onPress: () => void rescue(item) },
        { ...drop, onPress: () => discard(item) },
      ];
    }
    const play: PopMenuItem = { key: "play", icon: "play", label: "재생", onPress: () => open(item._id, "play") };
    if (item.teamId) {
      const team = teamOf(item);
      return [
        play,
        { key: "mine", icon: "person-outline", label: "내 대형으로 복사", onPress: () => void copy(item) },
        ...(team?.canEdit
          ? [{ key: "copy", icon: "copy-outline" as const, label: "팀 안에서 복사", onPress: () => void copyToTeam(item, team) }]
          : []),
        save,
        ...(team?.canEdit ? [drop] : []),
      ];
    }
    const { shareUrl } = item;
    return [
      play,
      ...(shareUrl
        ? [
            { key: "link", icon: "link-outline" as const, label: "링크 보내기", onPress: () => void run(() => sendLink(item.title, shareUrl), "링크를 보내지 못했어요.") },
            { key: "unshare", icon: "unlink-outline" as const, label: "링크 공유 끄기", onPress: () => stopShare(item) },
          ]
        : [{ key: "share", icon: "link-outline" as const, label: "링크로 공유", onPress: () => startShare(item) }]),
      { key: "copy", icon: "copy-outline", label: "복사", onPress: () => void copy(item) },
      ...(editableTeams.length
        ? [
            {
              key: "team",
              icon: "people-outline" as const,
              label: "팀 대형으로 복사",
              onPress: () =>
                editableTeams.length === 1 ? void copyToTeam(item, editableTeams[0]) : setMenu({ kind: "team", item, ...at }),
            },
          ]
        : []),
      save,
      drop,
    ];
  };

  const menuProps = (now: Menu): { label: string; title: string; items: PopMenuItem[] } => {
    switch (now.kind) {
      case "account":
        return { label: "계정 메뉴", title: user.email || user.name, items: accountItems };
      case "upload":
        return {
          label: "올릴 대형 고르기",
          title: "올릴 대형 고르기",
          items: now.uploads.map((item) => ({ key: item._id, label: item.title, onPress: () => void upload(item) })),
        };
      case "team":
        return {
          label: "복사할 팀 고르기",
          title: "복사할 팀 고르기",
          items: editableTeams.map((team) => ({
            key: team._id,
            icon: "people-outline",
            label: team.name,
            onPress: () => void copyToTeam(now.item, team),
          })),
        };
      default:
        return { label: `${now.item.title} 메뉴`, title: now.item.title, items: cardItems(now.item, { x: now.x, y: now.y }) };
    }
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
          onAdd: team.canEdit ? () => void createIn(team) : undefined,
          items: docsOf(team._id),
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
                onPress={(e) => setMenu({ kind: "account", x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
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
              <Pressable
                style={({ pressed }) => [styles.trash, pressed && styles.pressed]}
                onPress={() => router.push("/trash")}
                hitSlop={10}
                accessibilityRole="button"
              >
                <Ionicons name="trash-outline" size={15} color={colors.textSub} />
                <Text style={styles.trashText}>휴지통</Text>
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
        onMenu={(item, x, y) => setMenu({ kind: "card", item, x, y })}
        tag={(item) => (unsent.includes(item._id) ? UNSENT : item.shareUrl ? SHARED : null)}
        busy={busy}
      />

      {menu ? (
        <PopMenu
          key={menu.kind}
          x={menu.x}
          y={menu.y}
          {...menuProps(menu)}
          // 고른 일이 다음 메뉴(복사할 팀)를 열었으면 닫지 않는다
          onClose={() => setMenu((now) => (now === menu ? null : now))}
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
  account: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 },
  accountButton: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  accountName: { flexShrink: 1, color: colors.textSub, fontSize: 13 },
  trash: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 5 },
  trashText: { color: colors.textSub, fontSize: 13 },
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
