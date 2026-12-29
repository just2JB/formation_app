import { useMemo, useRef, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TrackDecoder } from "@/components/TrackDecoder";
import { PracticeBar } from "@/features/helper/PracticeBar";
import { useAutoClips } from "@/features/helper/useAutoClips";
import { usePractice } from "@/features/helper/usePractice";
import { useEvent } from "@/lib/hooks/useEvent";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import { MARK_MAX, formationTimes } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { EditorBar } from "./EditorBar";
import { EditorModals } from "./EditorModals";
import { EditorPopovers } from "./EditorPopovers";
import { FOCUS_LIFT } from "./FocusOverlay";
import { useEditor, type EditorProps } from "./hooks/useEditor";
import { LandscapeBody } from "./LandscapeBody";
import { MarkBar } from "./panels/MarkBar";
import { PosePanel } from "./panels/PosePanel";
import { SelectionBar } from "./selection/SelectionBar";
import { AudioBar } from "./playback/AudioBar";
import { PlayerPanel } from "./playback/PlayerPanel";
import { PlayerTile, ViewTiles } from "./playback/PlayerTile";
import { PlayerTransport } from "./playback/PlayerTransport";
import { PlaybackModals } from "./PlaybackModals";
import { SelDock } from "./SelDock";
import { StageActions } from "./StageActions";
import { StagePane } from "./StagePane";
import { StageTools } from "./StageTools";
import { Timeline } from "./timeline/Timeline";
import { DismissZone } from "./ui/DismissZone";

/** 편집기: useEditor 의 상태를 받아, 화면 크기와 모드에 맞춰 무대 · 타임라인 · 재생 줄을 쌓는다 */
export function Editor(props: EditorProps) {
  const editor = useEditor(props);
  const practice = usePractice(editor, props.id);
  /** 연습하는 동안 도우미는 안내 줄에 앉아 있다 */
  const seat = !practice;
  useAutoClips(editor.editMode && !editor.play.playing, editor.view, editor.bends);
  const { screen, sideways, canEdit, mode, editMode, edits, play, transport, settings, beat, audio, media } = editor;
  const { now, view, selection, moves, pose, formations, marks, windows, show } = editor;
  const { wide, landscape, tall, full } = screen;
  const { doc, shown } = edits;
  const { openQuick } = windows;
  // SafeAreaView 를 쓰지 않는다: 댄서 메뉴에서 이름을 쓸 때 키보드 높이만큼 무대가 줄어든다 (useBarInsets 설명)
  const bars = useBarInsets();
  const screenRef = useRef<ComponentRef<typeof View>>(null);
  const openExport = useEvent(() => screenRef.current?.measureInWindow((_x, y) => windows.open("share", y)));

  /* ───────── 고른 사람 막대: 폰은 아래 칸에, PC/패드와 전체 보기는 무대 위에 떠서 ───────── */
  const picked = editor.editable && selection.ids.length > 0;
  const docks = !wide && !full;
  const posePanel = useMemo(
    () =>
      pose.on ? (
        <PosePanel title={pose.title} level={pose.level} docked={docks} onLevel={pose.changeLevel} onClose={pose.close} />
      ) : null,
    [pose.on, pose.title, pose.level, docks, pose.changeLevel, pose.close],
  );
  // 끄는 동안 문서(shown)가 그대로면 같은 요소다: 막대와 아래 칸(memo)이 프레임마다 다시 그려지지 않는다
  const bar = useMemo(
    () => (
      <SelectionBar
        {...(docks ? { header: posePanel, strip: landscape, seat } : { floating: true, lift: full ? FOCUS_LIFT : undefined })}
        doc={shown}
        index={now.editIndex}
        ids={selection.ids}
        canPaste={moves.canPaste}
        onCopy={moves.copy}
        onPaste={moves.paste}
        onSlide={moves.slide}
        onSlideEnd={moves.slideEnd}
        onAnimate={now.animateNext}
        onCommit={edits.commit}
        onOpenDancer={show.dancer}
        onTemplate={show.arrange}
      />
    ),
    [docks, posePanel, landscape, seat, full, shown, now.editIndex, selection.ids, moves, now.animateNext, edits.commit, show],
  );

  /* ───────── 화면 조각: 폰 세로 · 폰 가로 · PC/패드가 같은 조각을 다르게 쌓는다 ───────── */
  const hasNote = Boolean(now.note);
  const memo = useMemo(
    () => (canEdit || hasNote ? { filled: hasNote, onOpen: show.note } : null),
    [canEdit, hasNote, show],
  );
  const linked = Boolean(audio.name);
  const canBeatCount = beat.countGrid != null;

  const tools = full ? null : practice ? (
    <PracticeBar practice={practice} asleep={play.playing} />
  ) : editMode || tall ? (
    <StageTools
      editMode={editMode}
      view={view}
      snap={editor.snap}
      onSnap={editor.toggleSnap}
      adding={selection.adding}
      onAdding={selection.toggleAdding}
      land={sideways}
      onDismiss={selection.clear}
    />
  ) : null;
  // 전체 보기에서도 보인다
  const markBar = marks.on ? (
    <MarkBar
      tool={marks.tool}
      selected={marks.look}
      count={marks.count}
      max={MARK_MAX}
      onShape={marks.changeShape}
      onColor={marks.changeColor}
      onRotate={marks.rotate}
      onSize={marks.resize}
      onRemove={marks.remove}
      onDone={marks.stop}
    />
  ) : null;
  const stage = (
    <StagePane
      editor={editor}
      posePanel={posePanel}
      memo={memo}
      floatingBar={picked && !docks && !edits.held?.hide ? bar : null}
    />
  );
  const actions = (
    <StageActions
      screen={screen}
      editMode={editMode}
      dancerCount={doc.dancers.length}
      memo={memo}
      video={media.videoButton}
      view3d={view.view3d}
      settings={settings}
      loopOn={play.loop.on}
      canBeatCount={canBeatCount}
      playing={play.playing}
      seat={seat}
      onDancers={show.dancers}
      onStage={show.stage}
      onVideo={media.pressVideo}
      onQuick={openQuick}
      onOpenCount={show.count}
    />
  );
  const shownTimes = useMemo(() => formationTimes(shown), [shown]);
  const timeline = (
    <Timeline
      stage={shown.stage}
      dancers={shown.dancers}
      formations={shown.formations}
      times={shownTimes}
      endMs={play.endMs}
      time={play.time}
      playing={play.playing}
      rate={settings.rate}
      selectedIndex={now.index}
      canEdit={editMode && !play.playing && !marks.on}
      loop={play.loop}
      tempoMarks={shown.tempoChanges}
      beatGrid={beat.countGrid}
      onSeek={now.scrub}
      onSelect={now.select}
      onAdd={show.add}
      addDisabled={formations.full}
      onCardMenu={show.card}
      onReorder={formations.reorder}
      onHoldPreviewStart={formations.startHold}
      onHoldPreview={formations.changeHold}
      onHoldPreviewEnd={formations.endHold}
    />
  );
  /** 편집 모드와 폰 세로의 재생 줄 */
  const audioBar = (
    <AudioBar
      shape={wide ? "wide" : sideways ? "land" : "phone"}
      play={transport}
      settings={settings}
      linked={linked}
      text={media.text}
      onQuick={openQuick}
      onOpenSettings={show.sound}
    />
  );
  /** PC/패드와 폰 가로의 재생 모드에서 쓰는 큰 재생 줄 */
  const player = (
    <PlayerTransport
      play={transport}
      settings={settings}
      canBeatCount={canBeatCount}
      land={sideways}
      onQuick={openQuick}
      onOpenCount={show.count}
      onOpenSettings={show.sound}
    />
  );

  /* ───────── 배치 ───────── */
  /** PC/패드 재생 모드: 오른쪽에 설정 칸 */
  const paneled = wide && !editMode && !full;
  const body = sideways ? (
    <LandscapeBody
      land={editor.land}
      top={
        <>
          {tools}
          {markBar}
        </>
      }
      stage={stage}
      under={
        editMode ? (
          actions
        ) : (
          <View style={styles.landTiles}>
            <View style={styles.landTilesRow}>
              <ViewTiles view={view} />
              <PlayerTile
                spot="video"
                icon="videocam-outline"
                label={t("영상")}
                value={media.videoButton.text}
                on={media.videoButton.shown}
                onPress={media.pressVideo}
              />
            </View>
          </View>
        )
      }
      timeline={timeline}
      dock={editMode ? audioBar : <View style={styles.landPlayer}>{player}</View>}
      covered={picked}
      onDismiss={selection.clear}
    />
  ) : (
    <>
      {tools}
      {markBar}
      {stage}
      {/* 전체 보기에선 무대만 (재생 조절은 무대 위 알약) */}
      {full ? null : (
        <DismissZone onDismiss={selection.clear}>
          {!wide ? (
            <>
              {actions}
              {timeline}
              {audioBar}
            </>
          ) : editMode ? (
            <>
              {actions}
              {audioBar}
              {timeline}
            </>
          ) : (
            <View style={styles.wideFoot}>
              {timeline}
              {player}
              {media.note ? <Text style={styles.note}>{media.note}</Text> : null}
            </View>
          )}
        </DismissZone>
      )}
    </>
  );

  return (
    <View style={styles.screen} ref={screenRef}>
      <DismissZone
        onDismiss={windows.dismiss}
        style={[
          styles.screen,
          { paddingBottom: bars.bottom },
          // 가로 폰은 노치 · 둥근 모서리가 양옆에 온다
          landscape && { paddingLeft: bars.left, paddingRight: bars.right },
        ]}
      >
        <EditorBar
          screen={screen}
          title={doc.title}
          mode={mode}
          canEdit={canEdit}
          playing={play.playing}
          seat={seat}
          save={editor.save.notice}
          canUndo={edits.canUndo}
          canRedo={edits.canRedo}
          onUndo={edits.undo}
          onRedo={edits.redo}
          onMode={editor.switchMode}
          onRename={show.title}
          onExport={openExport}
          onBackups={show.backups}
          onDismiss={windows.dismiss}
        />

        <View style={[styles.body, paneled && styles.bodySplit]}>
          <View style={styles.main}>
            {body}
            {!wide ? (
              <SelDock open={picked && docks} strip={landscape}>
                {bar}
              </SelDock>
            ) : null}
          </View>

          {paneled ? (
            <PlayerPanel
              view={view}
              play={transport}
              settings={settings}
              beat={beat}
              bpm={doc.bpm}
              canEdit={canEdit}
              linked={linked}
              hasFile={Boolean(audio.uri)}
              video={media.videoButton}
              onDismiss={selection.clear}
              onOpenBeat={show.beat}
              onOpenAudio={show.sound}
              onPickAudio={media.pickAudio}
              onVideo={media.pressVideo}
              onExport={openExport}
              onShareAudio={media.shareAudio}
            />
          ) : null}
        </View>

        <EditorModals editor={editor} />
        <PlaybackModals editor={editor} />
      </DismissZone>

      <EditorPopovers editor={editor} />
      {/* 음원에서 파형 · 템포를 뽑는 숨은 칸 (일감이 있을 때만 뜬다) */}
      <TrackDecoder />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  bodySplit: { flexDirection: "row" },
  main: { flex: 1, minWidth: 0 },
  landTiles: { paddingBottom: 8 },
  landTilesRow: { flexDirection: "row", paddingHorizontal: 12, gap: 6, paddingTop: 4 },
  landPlayer: { paddingBottom: 4, borderTopWidth: 1, borderColor: "rgba(236,236,238,0.08)", backgroundColor: colors.bg },
  wideFoot: { backgroundColor: colors.bg, paddingBottom: 8 },
  note: { paddingHorizontal: 16, paddingBottom: 6, color: colors.textSub, fontSize: 12, textAlign: "center" },
});
