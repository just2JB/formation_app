import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import type { CardTag } from "@/components/CardTitle";
import { ListNotice } from "@/components/ListNotice";
import { HeaderButton } from "@/components/PageHeader";
import { PopMenu } from "@/components/PopMenu";
import { useSpot } from "@/features/helper/spots";
import { useStartPractice } from "@/features/helper/useStartPractice";
import { WelcomeCard } from "@/features/helper/WelcomeCard";
import { useAuth } from "@/lib/account/AuthContext";
import { cloudLinks, dropLinks } from "@/lib/cloud/cloudCopy";
import { confirmRemove } from "@/lib/dialogs";
import { useJob } from "@/lib/hooks/useJob";
import { loadShelf, useDeviceList } from "@/lib/storage/choreoShelf";
import { copyChoreography, createChoreography, deleteChoreography, getChoreography } from "@/lib/storage/localChoreo";
import { SETTINGS, useSavedFlag } from "@/lib/storage/useSavedSetting";
import { useSaved } from "@/lib/storage/savedStore";
import type { ChoreoSummary } from "@/model/choreoShelf";
import { createInitialDoc } from "@/model/formationModel";
import { parseShareFile } from "@/model/formationShare";
import { k, t } from "@/model/i18n";
import { ChoreoList, ListSkeleton } from "./ChoreoList";
import { EmptyHome } from "./EmptyHome";
import { HomeHeader, type HomeTabs } from "./HomeHeader";
import { pickShareFile } from "./pickShareFile";
import { copyTitle, uniqueTitle } from "./uniqueTitle";
import { useUpload } from "./useUpload";

const UPLOADED: CardTag = { icon: "cloud-done-outline", text: k("클라우드에 올림") };
const NONE: ChoreoSummary[] = [];

/** 누르기 시작할 때 미리 읽어 둔다: 화면이 넘어가는 동안 기다리지 않게 */
const warm = (item: ChoreoSummary) => void getChoreography(item._id).catch(() => {});

/** 기기에 저장한 대형. 로그인과 인터넷 없이 쓴다 (웹 PersonalFormations.jsx 이식) */
export function DeviceHome({ tab, onTab }: HomeTabs) {
  const router = useRouter();
  const { user } = useAuth();
  const list = useDeviceList();
  const items = list ?? NONE;
  const links = useSaved(cloudLinks);
  const [failed, setFailed] = useState(false);
  const { busy, doing, run } = useJob();
  // 새 대형 메뉴 · 카드 메뉴: 누른 자리
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [cardMenu, setCardMenu] = useState<{ item: ChoreoSummary; x: number; y: number } | null>(null);

  // 보통은 켤 때 이미 읽었다 (boot.ts)
  const load = useCallback(() => {
    loadShelf().then(
      () => setFailed(false),
      () => setFailed(true),
    );
    cloudLinks.load().catch(() => {});
  }, []);
  useEffect(load, [load]);

  const upload = useUpload(run);
  const open = useCallback(
    (id: string, mode: "edit" | "play") => router.push({ pathname: "/choreo/[id]", params: { id, mode } }),
    [router],
  );
  const openCard = useCallback((item: ChoreoSummary, mode: "edit" | "play") => open(item._id, mode), [open]);
  const openMenu = useCallback((item: ChoreoSummary, x: number, y: number) => setCardMenu({ item, x, y }), []);
  /** 지금 로그인한 사람이 클라우드에 올린 대형인지 */
  const isUploaded = (item: ChoreoSummary) => user != null && links?.[item._id]?.userId === user._id;

  const create = () =>
    run(async () => {
      const people = Array.from({ length: 4 }, () => ({}));
      const created = await createChoreography(createInitialDoc(uniqueTitle(t("새 대형"), items), people));
      open(created._id, "edit");
    }, t("대형을 만들지 못했어요."));

  // 다른 팀에서 내보낸 데이터 파일로 새 안무 만들기 (웹 TeamFormationTab handleImport)
  const importFile = () =>
    run(async () => {
      const text = await pickShareFile();
      if (text == null) return;
      const source = parseShareFile(text);
      const created = await createChoreography({ ...source, title: uniqueTitle(source.title, items) });
      open(created._id, "edit");
    }, t("파일을 가져오지 못했어요."));

  const copy = (item: ChoreoSummary) =>
    run(async () => {
      await copyChoreography(item._id, copyTitle(item.title, items));
    }, t("대형을 복사하지 못했어요."));

  const remove = (item: ChoreoSummary) =>
    confirmRemove(
      t("'{title}' 삭제", { title: item.title }),
      [t("저장한 버전까지 모두 지워지고 되살릴 수 없어요."), isUploaded(item) && t("클라우드에 올린 대형은 남아 있어요.")].filter(Boolean).join(" "),
      t("삭제"),
      () =>
        void run(async () => {
          await deleteChoreography(item._id);
          await dropLinks((localId) => localId === item._id).catch(() => {});
        }, t("대형을 지우지 못했어요.")),
    );

  const empty = list?.length === 0;
  const newRef = useSpot("new-doc");
  const [helper] = useSavedFlag(SETTINGS.helper);
  const [met, setMet] = useSavedFlag(SETTINGS.helperMet);
  const startPractice = useStartPractice(run);
  /** 처음 켰을 때만 연습을 권한다 */
  const welcome = empty && helper && !met;
  return (
    <>
      <HomeHeader tab={tab} onTab={onTab} doing={doing} seat={!welcome}>
        {empty ? null : (
          <HeaderButton
            ref={newRef}
            icon="add"
            text={t("새 대형")}
            label={t("새 대형 추가")}
            busy={busy}
            onPress={(e) => setAddMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
          />
        )}
      </HomeHeader>
      {empty ? (
        <>
          <EmptyHome busy={busy} onCreate={() => void create()} onImport={() => void importFile()} />
          {welcome ? <WelcomeCard busy={busy} onStart={startPractice} onSkip={() => setMet(true)} /> : null}
        </>
      ) : list || failed ? (
        <ChoreoList
          sections={[{ key: "device", items, empty: "" }]}
          menuSpot="doc-more"
          notice={failed ? <ListNotice text={t("목록을 불러오지 못했어요.")} button={t("다시 시도")} onPress={load} /> : null}
          onOpen={openCard}
          onMenu={openMenu}
          onTouch={warm}
          tag={(item) => (isUploaded(item) ? UPLOADED : null)}
        />
      ) : (
        <ListSkeleton title={false} />
      )}

      {addMenu ? (
        <PopMenu
          jelly
          {...addMenu}
          label={t("새 대형")}
          onClose={() => setAddMenu(null)}
          items={[
            { key: "new", icon: "add", label: t("빈 대형으로 시작"), onPress: () => void create() },
            { key: "import", icon: "document-attach-outline", label: t("파일에서 가져오기"), onPress: () => void importFile() },
          ]}
        />
      ) : null}
      {cardMenu ? (
        <PopMenu
          jelly
          x={cardMenu.x}
          y={cardMenu.y}
          label={t("{title} 메뉴", { title: cardMenu.item.title })}
          title={cardMenu.item.title}
          onClose={() => setCardMenu(null)}
          items={[
            { key: "play", icon: "play", label: t("재생"), onPress: () => open(cardMenu.item._id, "play") },
            { key: "copy", icon: "copy-outline", label: t("복사"), onPress: () => void copy(cardMenu.item) },
            { key: "upload", icon: "cloud-upload-outline", label: t("클라우드에 올리기"), onPress: () => void upload(cardMenu.item) },
            { key: "delete", icon: "trash-outline", label: t("삭제"), danger: true, onPress: () => remove(cardMenu.item) },
          ]}
        />
      ) : null}
    </>
  );
}
