import { PopMenu } from "@/components/PopMenu";
import { PlaybackBeatModal } from "./beat/PlaybackBeatModal";
import { ExportSheet } from "./export/ExportSheet";
import type { EditorState } from "./hooks/useEditor";
import { CountInSettings } from "./playback/CountInSettings";
import { OptionSheet } from "./ui/OptionSheet";

/** 편집 · 재생 모드가 같이 쓰는 창: 재생 설정 · 박자 카운트 · 시작 카운트 · 내보내기 · 영상 불러오기 */
export function PlaybackModals({ editor }: { editor: EditorState }) {
  const { media } = editor;
  const { shown, close } = editor.windows;
  const { videoSource } = shown;
  return (
    <>
      {shown.share != null ? (
        <ExportSheet doc={editor.edits.doc} flipped={editor.view.flipped} dropTop={shown.share} onClose={() => close("share")} />
      ) : null}

      {shown.playback ? <PlaybackBeatModal editor={editor} initialTab={shown.playback} onClose={() => close("playback")} /> : null}

      {videoSource ? (
        <PopMenu
          x={videoSource.x}
          y={videoSource.y}
          label="영상 불러오기"
          title="무대와 같이 볼 영상"
          onClose={() => close("videoSource")}
          items={[
            { key: "photos", icon: "images-outline", label: "사진 앱에서 고르기", onPress: () => void media.addVideo("photos") },
            { key: "files", icon: "folder-open-outline", label: "파일에서 고르기", onPress: () => void media.addVideo("files") },
          ]}
        />
      ) : null}

      {shown.count ? (
        <OptionSheet title="시작 카운트" above={shown.count} onClose={() => close("count")}>
          <CountInSettings settings={editor.settings} beat={editor.beat} />
        </OptionSheet>
      ) : null}
    </>
  );
}
