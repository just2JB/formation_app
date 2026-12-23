import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ChoreoList, ListSkeleton } from "@/components/ChoreoList";
import { HomeHeader, type HomeTabs } from "@/components/HomeHeader";
import { ListNotice } from "@/components/ListNotice";
import { HeaderButton } from "@/components/PageHeader";
import { PopMenu } from "@/components/PopMenu";
import type { CardTag } from "@/components/CardTitle";
import { useAuth } from "@/lib/AuthContext";
import { dropLinks, readLinks } from "@/lib/cloudCopy";
import { confirmAsk } from "@/lib/dialogs";
import {
  copyChoreography,
  createChoreography,
  deleteChoreography,
  listChoreographies,
  type ChoreoSummary,
} from "@/lib/localChoreo";
import { pickShareFile } from "@/lib/pickShareFile";
import { copyTitle, uniqueTitle } from "@/lib/uniqueTitle";
import { useJob } from "@/lib/useJob";
import { createInitialDoc } from "@/model/formationModel";
import { parseShareFile } from "@/model/formationShare";
import { EmptyHome } from "./EmptyHome";
import { useUpload } from "./useUpload";

const UPLOADED: CardTag = { icon: "cloud-done-outline", text: "클라우드에 올림" };

/** 기기에 저장한 대형. 로그인과 인터넷 없이 쓴다 (웹 PersonalFormations.jsx 이식) */
export function DeviceHome({ tab, onTab }: HomeTabs) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?._id;
  const [items, setItems] = useState<ChoreoSummary[]>([]);
  /** 지금 로그인한 사람이 클라우드에 올린 대형 */
  const [uploaded, setUploaded] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, doing, run } = useJob();
  // 새 대형 메뉴 · 카드 메뉴: 누른 자리
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [cardMenu, setCardMenu] = useState<{ item: ChoreoSummary; x: number; y: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, links] = await Promise.all([listChoreographies(), readLinks()]);
      setItems(list);
      setUploaded(new Set(Object.keys(links).filter((id) => links[id].userId === userId)));
      setLoadError(null);
    } catch {
      setLoadError("목록을 불러오지 못했어요.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const upload = useUpload(run, load);
  const open = useCallback(
    (id: string, mode: "edit" | "play") => router.push({ pathname: "/choreo/[id]", params: { id, mode } }),
    [router],
  );
  const openCard = useCallback((item: ChoreoSummary, mode: "edit" | "play") => open(item._id, mode), [open]);
  const openMenu = useCallback((item: ChoreoSummary, x: number, y: number) => setCardMenu({ item, x, y }), []);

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
      await copyChoreography(item._id, copyTitle(item.title, items));
      await load();
    }, "대형을 복사하지 못했어요.");

  const remove = (item: ChoreoSummary) =>
    confirmAsk(
      `'${item.title}' 삭제`,
      `저장한 버전까지 모두 지워지고 되살릴 수 없어요.${uploaded.has(item._id) ? " 클라우드에 올린 대형은 남아 있어요." : ""}`,
      "삭제",
      () =>
        void run(async () => {
          await deleteChoreography(item._id);
          await dropLinks((localId) => localId === item._id).catch(() => {});
          await load();
        }, "대형을 지우지 못했어요."),
    );

  const empty = !loading && !loadError && items.length === 0;
  return (
    <>
      <HomeHeader tab={tab} onTab={onTab} doing={doing}>
        {empty ? null : (
          <HeaderButton
            icon="add"
            text="새 대형"
            label="새 대형 추가"
            busy={busy}
            onPress={(e) => setAddMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
          />
        )}
      </HomeHeader>
      {loading ? (
        <ListSkeleton title={false} />
      ) : empty ? (
        <EmptyHome busy={busy} onCreate={() => void create()} onImport={() => void importFile()} />
      ) : (
        <ChoreoList
          sections={[{ key: "device", items, empty: "" }]}
          notice={loadError ? <ListNotice text={loadError} button="다시 시도" onPress={() => void load()} /> : null}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
          onOpen={openCard}
          onMenu={openMenu}
          tag={(item) => (uploaded.has(item._id) ? UPLOADED : null)}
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
            { key: "upload", icon: "cloud-upload-outline", label: "클라우드에 올리기", onPress: () => void upload(cardMenu.item) },
            { key: "delete", icon: "trash-outline", label: "삭제", danger: true, onPress: () => remove(cardMenu.item) },
          ]}
        />
      ) : null}
    </>
  );
}
