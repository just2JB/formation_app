import { useCallback, useState } from "react";
import { PopMenu } from "@/components/PopMenu";
import { TextPrompt } from "@/components/TextPrompt";
import { confirmAsk } from "@/lib/dialogs";
import { patchPlayerItem, type PlayerItem } from "@/lib/storage/playerShelf";

const NAME_MAX = 60;

/** 목록과 재생 화면이 같이 쓰는 메뉴: 이름 바꾸기 · 삭제. onRemove: 지우겠다고 답했을 때 */
export function useMediaMenu(onRemove: (item: PlayerItem) => void) {
  const [menu, setMenu] = useState<{ item: PlayerItem; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<PlayerItem | null>(null);
  const open = useCallback((item: PlayerItem, x: number, y: number) => setMenu({ item, x, y }), []);

  const rename = (value: string) => {
    const name = value.trim();
    if (renaming && name && name !== renaming.name) void patchPlayerItem(renaming.id, { name }).catch(() => {});
    setRenaming(null);
  };
  const askRemove = (item: PlayerItem) =>
    confirmAsk(`'${item.name}' 삭제`, "플레이어에 넣은 사본만 지워지고 원본은 남아 있어요.", "삭제", () => onRemove(item));

  const element = (
    <>
      {menu ? (
        <PopMenu
          x={menu.x}
          y={menu.y}
          label={`${menu.item.name} 메뉴`}
          title={menu.item.name}
          onClose={() => setMenu(null)}
          items={[
            { key: "rename", icon: "create-outline", label: "이름 바꾸기", onPress: () => setRenaming(menu.item) },
            { key: "delete", icon: "trash-outline", label: "삭제", danger: true, onPress: () => askRemove(menu.item) },
          ]}
        />
      ) : null}
      {renaming ? (
        <TextPrompt visible title="이름 바꾸기" initial={renaming.name} maxLength={NAME_MAX} onCancel={() => setRenaming(null)} onSubmit={rename} />
      ) : null}
    </>
  );
  return { open, shown: menu != null, element };
}
