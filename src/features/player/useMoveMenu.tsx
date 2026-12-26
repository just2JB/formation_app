import { useCallback, useState } from "react";
import { PopMenu } from "@/components/PopMenu";
import { TextPrompt } from "@/components/TextPrompt";
import { useJob } from "@/lib/hooks/useJob";
import { addPlayerFolder, usePlayerFolders, type PlayerFolder } from "@/lib/storage/playerFolders";
import { movePlayerItems, type PlayerItem } from "@/lib/storage/playerShelf";
import { t } from "@/model/i18n";
import { FOLDER_NAME_MAX } from "@/model/playerFolder";

const NONE: PlayerFolder[] = [];

/** 어느 폴더로 옮길지 고르는 메뉴. 폴더가 하나도 없으면 새 폴더의 이름부터 묻는다 */
export function useMoveMenu(onMoved?: () => void) {
  const folders = usePlayerFolders() ?? NONE;
  const [menu, setMenu] = useState<{ items: PlayerItem[]; x: number; y: number } | null>(null);
  const [naming, setNaming] = useState<PlayerItem[] | null>(null);
  const { run } = useJob();

  const any = folders.length > 0;
  const open = useCallback((items: PlayerItem[], x: number, y: number) => (any ? setMenu({ items, x, y }) : setNaming(items)), [any]);
  /** to: 폴더의 id, 폴더 밖이면 null, 새 폴더면 그 폴더를 만드는 일 */
  const move = (items: PlayerItem[], to: string | null | (() => Promise<PlayerFolder>)) =>
    void run(async () => {
      const folder = typeof to === "function" ? (await to()).id : to;
      await movePlayerItems(
        items.map((item) => item.id),
        folder,
      );
      onMoved?.();
    }, t("옮기지 못했어요."));

  const element = (
    <>
      {menu ? (
        <PopMenu
          jelly
          x={menu.x}
          y={menu.y}
          label={t("옮길 폴더")}
          title={menu.items.length > 1 ? t("파일 {n}개", { n: menu.items.length }) : menu.items[0].name}
          onClose={() => setMenu(null)}
          items={[
            { key: "new", icon: "add", label: t("새 폴더"), onPress: () => setNaming(menu.items) },
            ...(menu.items.some((item) => folders.some((one) => one.id === item.folder))
              ? [{ key: "out", icon: "return-up-back-outline" as const, label: t("폴더에서 꺼내기"), onPress: () => move(menu.items, null) }]
              : []),
            ...folders.map(({ id, name }) => ({
              key: id,
              icon: "folder-outline" as const,
              label: name,
              checked: menu.items.every((item) => item.folder === id),
              onPress: () => move(menu.items, id),
            })),
          ]}
        />
      ) : null}
      {naming ? (
        <TextPrompt
          title={t("새 폴더")}
          placeholder={t("폴더 이름")}
          maxLength={FOLDER_NAME_MAX}
          onCancel={() => setNaming(null)}
          onSubmit={(name) => {
            setNaming(null);
            move(naming, () => addPlayerFolder(name));
          }}
        />
      ) : null}
    </>
  );
  /** moveTo: 메뉴 없이 바로 옮긴다 · makeFor: 새 폴더의 이름을 묻고 거기로 옮긴다 */
  return { open, moveTo: move, makeFor: setNaming, shown: menu != null || naming != null, element };
}
