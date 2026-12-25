import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text } from "react-native";
import type { Account } from "@/api/client";
import type { CardTag } from "@/components/CardTitle";
import { ListNotice } from "@/components/ListNotice";
import { HeaderButton, HeaderIcon } from "@/components/PageHeader";
import { PopMenu, type PopMenuItem } from "@/components/PopMenu";
import { SignInPanel } from "@/features/auth/SignInPanel";
import { useAccountActions } from "@/features/auth/useAccountActions";
import { useAuth } from "@/lib/account/AuthContext";
import { readKept } from "@/lib/cloud/cloudChoreo";
import { tell } from "@/lib/dialogs";
import { useJob } from "@/lib/hooks/useJob";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { listChoreographies } from "@/lib/storage/localChoreo";
import { SETTINGS, useSavedFlag } from "@/lib/storage/useSavedSetting";
import { colors } from "@/lib/theme";
import type { ChoreoSummary } from "@/model/choreoShelf";
import type { CloudSummary } from "@/model/cloudList";
import { ChoreoList, ListSkeleton, type ChoreoSection } from "./ChoreoList";
import { HomeHeader, type HomeTabs } from "./HomeHeader";
import { useCloudActions } from "./useCloudActions";
import { useCloudHome } from "./useCloudHome";
import { useUpload } from "./useUpload";

const UNSENT: CardTag = { icon: "cloud-offline-outline", text: "저장 대기", strong: true };
const SHARED: CardTag = { icon: "link-outline", text: "링크 공유 중" };

/** 클라우드에 올린 대형. 여기를 열 때만 로그인과 인터넷이 필요하다 */
export function CloudHome(tabs: HomeTabs) {
  const { user, ready } = useAuth();
  const layout = usePageLayout();
  if (user) return <SignedIn key={user._id} user={user} {...tabs} />;
  return (
    <>
      <HomeHeader {...tabs} />
      {ready ? <SignInPanel layout={layout} /> : null}
    </>
  );
}

type Menu = { x: number; y: number } & (
  | { kind: "card"; item: CloudSummary }
  /** 팀 대형으로 복사할 팀 고르기 */
  | { kind: "team"; item: CloudSummary }
  | { kind: "upload"; uploads: ChoreoSummary[] }
);

function SignedIn({ user, tab, onTab }: HomeTabs & { user: Account }) {
  const router = useRouter();
  const userId = user._id;
  const [hintOff, setHintOff] = useSavedFlag(SETTINGS.linkHintOff);
  const { list, lost, unsent, problem, refreshing, load, refresh } = useCloudHome(userId);
  const [menu, setMenu] = useState<Menu | null>(null);
  const { busy, doing, run } = useJob();

  const open = useCallback(
    (id: string, mode: "edit" | "play") => router.push({ pathname: "/choreo/[id]", params: { id, mode } }),
    [router],
  );
  const openCard = useCallback((item: CloudSummary, mode: "edit" | "play") => open(item._id, mode), [open]);
  const openMenu = useCallback((item: CloudSummary, x: number, y: number) => setMenu({ kind: "card", item, x, y }), []);
  /** 누르기 시작할 때 기기 사본을 미리 읽어 둔다 */
  const warm = useCallback((item: CloudSummary) => void readKept(userId, item._id).catch(() => {}), [userId]);

  const upload = useUpload(run);
  const { linkClub } = useAccountActions(user, run, load);
  const { createIn, copy, copyToTeam, sendUrl, startShare, stopShare, keep, rescue, discard, remove } = useCloudActions({
    userId,
    list,
    run,
    load,
    open,
  });

  const editableTeams = list?.teams.filter((team) => team.canEdit) ?? [];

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
      const team = editableTeams.find((one) => one._id === item.teamId);
      return [
        play,
        { key: "mine", icon: "person-outline", label: "내 대형으로 복사", onPress: () => void copy(item) },
        ...(team
          ? [{ key: "copy", icon: "copy-outline" as const, label: "팀 안에서 복사", onPress: () => void copyToTeam(item, team) }]
          : []),
        save,
        ...(team ? [drop] : []),
      ];
    }
    const { shareUrl } = item;
    return [
      play,
      ...(shareUrl
        ? [
            { key: "link", icon: "link-outline" as const, label: "링크 보내기", onPress: () => sendUrl(item, shareUrl) },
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
          items: list.teamDocs.filter((item) => item.teamId === team._id),
          empty: "아직 팀 대형이 없어요",
        })),
      ]
    : [];

  const waiting = !list && !problem;
  const slow = useSlow(waiting);
  const notice = problem ? (
    <ListNotice text={problem} button="다시 시도" onPress={() => void load()} />
  ) : !user.linked && !hintOff ? (
    <ListNotice
      icon="link-outline"
      text="동아리 팀 대형도 여기에서 보기"
      button="연동하기"
      disabled={busy}
      onPress={() => void linkClub()}
      onClose={() => setHintOff(true)}
    />
  ) : null;

  return (
    <>
      <HomeHeader tab={tab} onTab={onTab} doing={doing}>
        <HeaderIcon icon="trash-outline" label="휴지통" onPress={() => router.push("/trash")} />
        <HeaderButton
          icon="cloud-upload-outline"
          text="올리기"
          label="기기 대형을 클라우드에 올리기"
          busy={busy}
          onPress={(e) => void openUploads(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        />
      </HomeHeader>
      {waiting ? (
        <>
          {slow ? (
            <Text style={styles.waking} accessibilityLiveRegion="polite">
              {WAKING}
            </Text>
          ) : null}
          <ListSkeleton />
        </>
      ) : (
        <ChoreoList
          sections={sections}
          notice={notice}
          refreshing={refreshing}
          onRefresh={refresh}
          onOpen={openCard}
          onMenu={openMenu}
          onTouch={warm}
          tag={(item) => (unsent.includes(item._id) ? UNSENT : item.shareUrl ? SHARED : null)}
          busy={busy}
        />
      )}

      {menu ? (
        <PopMenu
          key={menu.kind}
          jelly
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
  waking: { paddingVertical: 8, color: colors.textSub, fontSize: 13, textAlign: "center" },
});
