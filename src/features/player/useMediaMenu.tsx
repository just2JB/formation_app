import { useCallback, useState } from "react";
import { PopMenu } from "@/components/PopMenu";
import { TextPrompt } from "@/components/TextPrompt";
import { confirmRemove } from "@/lib/dialogs";
import { patchPlayerItem, type PlayerItem } from "@/lib/storage/playerShelf";
import { k, t } from "@/model/i18n";
import { useMoveMenu } from "./useMoveMenu";

const NAME_MAX = 60;

/** 파일 삭제를 물을 때: 앱은 고른 파일의 사본을 만들어 쓴다 */
export const REMOVE_NOTE = k("플레이어에 넣은 사본만 지워지고 원본은 남아 있어요.");

type Options = {
  /** 지우겠다고 답했을 때 */
  onRemove: (item: PlayerItem) => void;
  /** 이 파일부터 여러 개를 고르기 시작한다 (목록에서만) */
  onPick?: (item: PlayerItem) => void;
};

/** 파일 하나의 메뉴. 목록과 재생 화면이 같이 쓴다 */
export function useMediaMenu({ onRemove, onPick }: Options) {
  const [menu, setMenu] = useState<{ item: PlayerItem; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<PlayerItem | null>(null);
  const open = useCallback((item: PlayerItem, x: number, y: number) => setMenu({ item, x, y }), []);
  const move = useMoveMenu();

  const rename = (value: string) => {
    const name = value.trim();
    if (renaming && name && name !== renaming.name) void patchPlayerItem(renaming.id, { name }).catch(() => {});
    setRenaming(null);
  };
  const askRemove = (item: PlayerItem) => confirmRemove(t("'{name}' 삭제", { name: item.name }), t(REMOVE_NOTE), t("삭제"), () => onRemove(item));

  const element = (
    <>
      {menu ? (
        <PopMenu
          jelly
          x={menu.x}
          y={menu.y}
          label={t("{name} 메뉴", { name: menu.item.name })}
          title={menu.item.name}
          onClose={() => setMenu(null)}
          items={[
            { key: "rename", icon: "create-outline", label: t("이름 바꾸기"), onPress: () => setRenaming(menu.item) },
            { key: "move", icon: "folder-outline", label: t("폴더로 옮기기"), onPress: () => move.open([menu.item], menu.x, menu.y) },
            ...(onPick
              ? [{ key: "pick", icon: "checkmark-circle-outline" as const, label: t("여러 개 선택"), onPress: () => onPick(menu.item) }]
              : []),
            { key: "delete", icon: "trash-outline", label: t("삭제"), danger: true, onPress: () => askRemove(menu.item) },
          ]}
        />
      ) : null}
      {renaming ? (
        <TextPrompt title={t("이름 바꾸기")} initial={renaming.name} maxLength={NAME_MAX} onCancel={() => setRenaming(null)} onSubmit={rename} />
      ) : null}
      {move.element}
    </>
  );
  return { open, move, askRemove, shown: menu != null || move.shown, element };
}
