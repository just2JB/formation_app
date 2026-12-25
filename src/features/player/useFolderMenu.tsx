import { useCallback, useState } from "react";
import { PopMenu } from "@/components/PopMenu";
import { TextPrompt } from "@/components/TextPrompt";
import { askChoice } from "@/lib/dialogs";
import { renamePlayerFolder } from "@/lib/storage/playerFolders";
import { FOLDER_NAME_MAX } from "@/model/playerFolder";
import type { FolderView } from "./useShelf";

/** 폴더 하나의 메뉴. 목록과 폴더 안이 같이 쓴다. onRemove: 지우겠다고 답했을 때 (withFiles: 든 파일까지) */
export function useFolderMenu(onRemove: (folder: FolderView, withFiles: boolean) => void) {
  const [menu, setMenu] = useState<{ folder: FolderView; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<FolderView | null>(null);
  const open = useCallback((folder: FolderView, x: number, y: number) => setMenu({ folder, x, y }), []);

  const rename = (value: string) => {
    const name = value.trim();
    if (renaming && name && name !== renaming.name) void renamePlayerFolder(renaming.id, name).catch(() => {});
    setRenaming(null);
  };
  const askRemove = (folder: FolderView) => {
    const count = folder.items.length;
    if (count === 0) {
      onRemove(folder, false);
      return;
    }
    askChoice(`'${folder.name}' 폴더 삭제`, `파일 ${count}개가 들어 있어요.`, [
      { text: "폴더만 삭제", onPress: () => onRemove(folder, false) },
      { text: "파일까지 삭제", onPress: () => onRemove(folder, true) },
      { text: "취소", cancel: true },
    ]);
  };

  const element = (
    <>
      {menu ? (
        <PopMenu
          jelly
          x={menu.x}
          y={menu.y}
          label={`${menu.folder.name} 메뉴`}
          title={menu.folder.name}
          onClose={() => setMenu(null)}
          items={[
            { key: "rename", icon: "create-outline", label: "이름 바꾸기", onPress: () => setRenaming(menu.folder) },
            { key: "delete", icon: "trash-outline", label: "폴더 삭제", danger: true, onPress: () => askRemove(menu.folder) },
          ]}
        />
      ) : null}
      {renaming ? (
        <TextPrompt title="폴더 이름" initial={renaming.name} maxLength={FOLDER_NAME_MAX} onCancel={() => setRenaming(null)} onSubmit={rename} />
      ) : null}
    </>
  );
  return { open, element };
}
