import { Redirect, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { HeaderIcon } from "@/components/PageHeader";
import { useLeave } from "@/lib/hooks/useLeave";
import { removePlayerFolder } from "@/lib/storage/playerFolders";
import { t } from "@/model/i18n";
import { EmptyFolder } from "./EmptyPlayer";
import { MediaShelf } from "./MediaShelf";
import { useFolderMenu } from "./useFolderMenu";
import { useShelf, type FolderView } from "./useShelf";

const PLAYER = "/player" as Href;
const NONE: FolderView[] = [];

/** 폴더 하나 안의 영상 · 음원 */
export function FolderScreen() {
  const { folder: id } = useLocalSearchParams<{ folder: string }>();
  const shelf = useShelf();
  if (!shelf) return null;
  const folder = shelf.folders.find((one) => one.id === id);
  return folder ? <Folder key={id} folder={folder} /> : <Redirect href={PLAYER} />;
}

function Folder({ folder }: { folder: FolderView }) {
  const { id, name, items } = folder;
  const leave = useLeave(PLAYER);
  // 화면이 닫힌 뒤에 지운다. 먼저 지우면 닫히는 동안 빈 화면이 보인다
  const removing = useRef<{ withFiles: boolean } | null>(null);
  useEffect(
    () => () => {
      if (removing.current) void removePlayerFolder(id, removing.current.withFiles).catch(() => {});
    },
    [id],
  );
  const menu = useFolderMenu((_folder, withFiles) => {
    removing.current = { withFiles };
    leave();
  });
  return (
    <>
      <MediaShelf
        title={name}
        folder={id}
        folders={NONE}
        items={items}
        onBack={leave}
        tools={
          <HeaderIcon
            icon="ellipsis-horizontal"
            label={t("{name} 폴더 메뉴", { name })}
            onPress={(e) => menu.open(folder, e.nativeEvent.pageX, e.nativeEvent.pageY)}
          />
        }
        empty={(busy, onPick) => <EmptyFolder busy={busy} onPick={onPick} />}
      />
      {menu.element}
    </>
  );
}
