import { useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { HeaderButton, PageHeader } from "@/components/PageHeader";
import { PopMenu } from "@/components/PopMenu";
import { TextPrompt } from "@/components/TextPrompt";
import { HelperSeat } from "@/features/helper/HelperSeat";
import { useSpot } from "@/features/helper/spots";
import { useJob } from "@/lib/hooks/useJob";
import type { MediaSource } from "@/lib/media/pickMedia";
import { addPlayerFolder, removePlayerFolder } from "@/lib/storage/playerFolders";
import { addPlayerItem, removePlayerItems, type PlayerItem } from "@/lib/storage/playerShelf";
import { t } from "@/model/i18n";
import { FOLDER_NAME_MAX } from "@/model/playerFolder";
import { SPOT } from "./DragLayer";
import { MediaGrid } from "./MediaGrid";
import { PickHeader } from "./PickHeader";
import { useFolderMenu } from "./useFolderMenu";
import { useMediaMenu } from "./useMediaMenu";
import { usePicking } from "./usePicking";
import type { FolderView } from "./useShelf";

type Props = {
  title: string;
  /** 보고 있는 폴더의 id (폴더 밖이면 null). 여기서 넣는 파일이 들어갈 곳 */
  folder: string | null;
  /** 파일보다 앞에 놓을 폴더들 */
  folders: FolderView[];
  items: PlayerItem[];
  /** 들어온 화면이면 돌아가는 일 */
  onBack?: () => void;
  /** 추가 버튼 앞에 놓을 것 */
  tools?: ReactNode;
  /** 넣은 것이 하나도 없을 때의 화면 (아직 읽지 않았으면 null) */
  empty: ((busy: boolean, onPick: (from: MediaSource) => void) => ReactNode) | null;
};

/** 플레이어의 목록 한 장. 탭의 첫 화면과 폴더 안이 같이 쓴다 */
export function MediaShelf({ title, folder, folders, items, onBack, tools, empty }: Props) {
  const router = useRouter();
  const addRef = useSpot("player-add");
  const { busy, run } = useJob();
  const [keeping, setKeeping] = useState(false);
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [naming, setNaming] = useState(false);
  const { ids, setIds, start, stop, toggle } = usePicking();

  const open = useCallback((item: PlayerItem) => router.push({ pathname: "/play/[id]", params: { id: item.id } }), [router]);
  const openFolder = useCallback(({ id }: { id: string }) => router.push({ pathname: "/player/[folder]", params: { folder: id } }), [router]);
  const menu = useMediaMenu({ onRemove: (item) => void run(() => removePlayerItems([item.id]), t("지우지 못했어요.")), onPick: start });
  const folderMenu = useFolderMenu((one, withFiles) => void run(() => removePlayerFolder(one.id, withFiles), t("폴더를 지우지 못했어요.")));

  const add = (from: MediaSource) =>
    void run(async () => {
      try {
        const added = await addPlayerItem(from, folder, () => setKeeping(true));
        if (added) open(added);
      } finally {
        setKeeping(false);
      }
    }, t("파일을 넣지 못했어요. 저장 공간을 확인해 주세요."));
  const drop = (item: PlayerItem, spot: string) => {
    if (spot === SPOT.remove) menu.askRemove(item);
    else if (spot === SPOT.make) menu.move.makeFor([item]);
    else menu.move.moveTo([item], spot === SPOT.out ? null : spot);
  };
  const makeFolder = (name: string) => {
    setNaming(false);
    void run(async () => openFolder(await addPlayerFolder(name)), t("폴더를 만들지 못했어요."));
  };

  const blank = empty != null && items.length === 0 && folders.length === 0;
  return (
    <>
      {ids ? (
        <PickHeader items={items} ids={ids} onIds={setIds} onStop={stop} run={run} />
      ) : (
        <PageHeader
          title={title}
          doing={keeping ? t("파일을 넣는 중") : null}
          lead={onBack && { icon: "chevron-back", label: t("뒤로"), onPress: onBack }}
        >
          <HelperSeat spot="seat-player" style={{ marginHorizontal: 6 }} />
          {tools}
          {blank ? null : (
            <HeaderButton
              ref={addRef}
              icon="add"
              text={t("추가")}
              label={t("영상 · 음원 추가")}
              busy={busy}
              onPress={(e) => setAddMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
            />
          )}
        </PageHeader>
      )}
      {blank ? (
        empty(busy, add)
      ) : (
        <MediaGrid
          folders={folders}
          items={items}
          inFolder={folder != null}
          picked={ids}
          onOpenFolder={openFolder}
          onFolderMenu={folderMenu.open}
          onOpen={open}
          onMenu={menu.open}
          onPick={toggle}
          onDrop={drop}
        />
      )}
      {addMenu ? (
        <PopMenu
          jelly
          {...addMenu}
          label={t("영상 · 음원 추가")}
          onClose={() => setAddMenu(null)}
          items={[
            { key: "photos", icon: "images-outline", label: t("사진 앱에서 고르기"), onPress: () => add("photos") },
            { key: "files", icon: "document-outline", label: t("파일에서 고르기"), onPress: () => add("files") },
            // 폴더는 한 겹만 둔다
            ...(folder == null ? [{ key: "folder", icon: "folder-outline" as const, label: t("새 폴더"), onPress: () => setNaming(true) }] : []),
          ]}
        />
      ) : null}
      {naming ? (
        <TextPrompt title={t("새 폴더")} placeholder={t("폴더 이름")} maxLength={FOLDER_NAME_MAX} onCancel={() => setNaming(false)} onSubmit={makeFolder} />
      ) : null}
      {menu.element}
      {folderMenu.element}
    </>
  );
}
