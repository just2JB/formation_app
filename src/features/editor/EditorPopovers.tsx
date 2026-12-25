import { useCallback } from "react";
import type { EditorState } from "./hooks/useEditor";
import { DancerMenu } from "./panels/DancerMenu";
import { QuickPopover } from "./playback/QuickPopover";

/**
 * 재생 줄 말풍선과 댄서 메뉴. 창(Modal)이 아니라 화면 안에 띄운다: 바깥을 누르면 닫히면서 그 누름이 아래 버튼 · 무대로 간다.
 * 안을 누를 때는 닫히지 않게, 바깥 누름을 알려 주는 칸(DismissZone)의 바깥에 둔다.
 */
export function EditorPopovers({ editor }: { editor: EditorState }) {
  const { editMode, edits, transport, settings, dancers, pose, save } = editor;
  const { shown, close } = editor.windows;
  const { quick, dancerMenu: menu } = shown;
  const closeQuick = useCallback(() => close("quick"), [close]);
  const closeMenu = useCallback(() => close("dancerMenu"), [close]);
  return (
    <>
      {quick ? (
        <QuickPopover
          key={quick.kind}
          kind={quick.kind}
          anchor={quick.anchor}
          play={transport}
          settings={settings}
          onClose={closeQuick}
        />
      ) : null}
      {menu ? (
        <DancerMenu
          dancers={edits.doc.dancers.filter((d) => menu.ids.includes(d.id))}
          x={menu.x}
          y={menu.y}
          onClose={closeMenu}
          onColor={(color) => dancers.recolor(menu.ids, color)}
          // 메뉴를 연 채 화면을 떠나면 고치던 이름이 늦게 온다: 그것까지 저장한다
          onRename={(id, name) => save.keepLatest(dancers.rename(id, name))}
          onRemove={() => dancers.remove(menu.ids)}
          onPose3d={editMode ? () => pose.open(menu.ids) : undefined}
        />
      ) : null}
    </>
  );
}
