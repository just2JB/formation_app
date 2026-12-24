import { PopMenu } from "@/components/PopMenu";
import { PlaybackBeatModal } from "./beat/PlaybackBeatModal";
import { ExportSheet } from "./export/ExportSheet";
import type { EditorState } from "./hooks/useEditor";
import { CountInSettings } from "./playback/CountInSettings";
import { OptionSheet } from "./ui/OptionSheet";

/** 편집 · 재생 모드가 같이 쓰는 창: 재생 설정 · 박자 카운트 · 시작 카운트 · 내보내기 · 영상 불러오기 */
export function PlaybackModals({ editor }: { editor: EditorState }) {
  const { canEdit, view, play, settings, beat, tempo, audio, media } = editor;
  const { shown, close } = editor.windows;
  const { doc } = editor.edits;
  const { video } = editor.stageVideo;
  const { videoSource } = shown;
  return (
    <>
      {shown.share != null ? (
        <ExportSheet doc={doc} flipped={view.flipped} dropTop={shown.share} onClose={() => close("share")} />
      ) : null}

      {shown.playback ? (
        <PlaybackBeatModal
          initialTab={shown.playback}
          onClose={() => close("playback")}
          rate={settings.rate}
          onRate={settings.setRate}
          loop={play.loop}
          onLoopPoint={play.setLoopPoint}
          onLoopToggle={play.setLoopOn}
          onLoopClear={play.clearLoop}
          countdownSec={settings.countdownSec}
          onCountdownSec={settings.setCountdownSec}
          countInBeats={settings.countInBeats}
          onCountInBeats={settings.setCountInBeats}
          audioName={audio.name}
          onPickAudio={() => void media.pickAudio()}
          onRemoveAudio={media.removeAudio}
          onShareAudio={() => void media.shareAudio()}
          onVideoSound={video && !audio.name ? () => media.askSound(video) : null}
          audioBusy={media.audioBusy}
          audioText={media.progress}
          audioFailed={media.failed}
          canEdit={canEdit}
          cloudAudio={audio.shelf}
          beatEnabled={beat.enabled}
          onBeatEnabled={beat.setEnabled}
          beatDisplay={beat.displayAt}
          onBeatDisplay={beat.setDisplayAt}
          flashOne={beat.flashOne}
          onFlashOne={beat.setFlashOne}
          metronome={beat.metronome}
          onMetronome={beat.setMetronome}
          musicOff={beat.musicOff}
          onMusicOff={beat.setMusicOff}
          clickVolume={beat.clickVolume}
          onClickVolume={beat.setClickVolume}
          tempo={tempo}
          bpm={doc.bpm}
          beatOffsetMs={doc.beatOffsetMs}
          tempoChanges={doc.tempoChanges}
          grid={beat.grid}
          audioUri={audio.uri}
          durationMs={play.endMs}
          time={play.time}
          playing={play.playing}
          onSeek={editor.now.scrub}
          onListen={editor.listen}
          onPause={play.pause}
        />
      ) : null}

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
          <CountInSettings
            countdownSec={settings.countdownSec}
            onCountdownSec={settings.setCountdownSec}
            countInBeats={settings.countInBeats}
            onCountInBeats={settings.setCountInBeats}
            canBeatCount={beat.countGrid != null}
          />
        </OptionSheet>
      ) : null}
    </>
  );
}
