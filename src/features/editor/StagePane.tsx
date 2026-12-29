import { useMemo, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors } from "@/lib/theme";
import type { XY } from "@/model/types";
import { LiveBeat, onFirstBeat } from "./beat/LiveBeat";
import { FOCUS_LIFT, FocusName, FocusPlay } from "./FocusOverlay";
import type { EditorState } from "./hooks/useEditor";
import { CountInNumber } from "./playback/CountInNumber";
import { Stage } from "./stage/Stage";
import { StageZoom } from "./stage/StageZoom";
import type { Flash } from "./stage/useStageFrame";
import { Formation3DView } from "./stage3d/Formation3DView";
import { NowName, NowNote } from "./StageInfo";
import type { MemoButton } from "./types";
import { VideoLayer } from "./video/VideoLayer";

type Props = {
  editor: EditorState;
  posePanel: ReactNode;
  memo: MemoButton;
  /** 무대 위에 떠 있는 고른 사람 막대 (PC/패드 · 전체 보기) */
  floatingBar: ReactNode;
};

/** 폰보다 좁은 화면: 오른쪽 위 카운트 · 떠 있는 막대와 겹치지 않게 자리를 비킨다 */
const NARROW = 600;

/** 무대 칸: 평면 또는 3D 무대와, 그 위에 겹치는 영상 · 카운트 · 대형 이름 · 메모 · 확대 (웹 .fmStageWrap) */
export function StagePane({ editor, posePanel, memo, floatingBar }: Props) {
  const { screen, sideways, land, canEdit, editMode, editable, edits, now, view } = editor;
  const { selection, moves, marks, pose, play, transport, settings, beat, audio, media, stageVideo } = editor;
  const { width, wide, tall, stageView, full, enterFull, exitFull } = screen;
  const { doc } = edits;
  const { time, playing } = play;
  const { video } = stageVideo;
  const { open } = editor.windows;
  const narrow = width < NARROW;

  const choose = useEvent((ids: string[]) => {
    selection.set(ids);
    // 대형 사이(이동 중)에 멈춰 있으면 고칠 수 없다: 도착할 대형으로 옮겨 가서 바로 고칠 수 있게 한다
    if (editMode && !playing && now.moving && ids.length > 0) now.select(now.index);
  });
  const pick3d = useEvent((id: string | null, additive: boolean) => {
    const { ids } = selection;
    // 여러 명 고르기면 더하고 뺀다. 그때는 빈 곳을 눌러도 고른 것이 그대로다
    if (!additive && !(editMode && selection.adding)) choose(id ? [id] : []);
    else if (id) choose(ids.includes(id) ? ids.filter((k) => k !== id) : [...ids, id]);
  });
  const pickArea = useEvent((ids: string[]) => choose([...new Set([...selection.ids, ...ids])]));
  const openDancerMenu = useEvent((ids: string[], x: number, y: number) => open("dancerMenu", { ids, x, y }));
  const openStageMenu = useEvent((point: XY, x: number, y: number) => open("stageMenu", { point, x, y }));

  /** 8카운트 첫 박마다 무대 테두리를 반짝인다 */
  const flashGrid = beat.flashOne && playing ? beat.countGrid : null;
  const flash = useMemo<Flash | null>(
    () => (flashGrid ? { time, on: (ms) => onFirstBeat(ms, flashGrid) } : null),
    [flashGrid, time],
  );

  const { ghost, curves, next, nextFrom, nextCurves } = now.trails;
  const both = {
    stage: doc.stage,
    dancers: doc.dancers,
    frames: now.frames,
    ghost,
    curves,
    nextGhost: next,
    nextFrom,
    nextCurves,
    selectedIds: selection.ids,
    facingRing: pose.ring,
    // 폰은 아래 고른 사람 칸 위에 붙인다
    facingPanel: wide || full ? posePanel : null,
    flash,
  };
  const wrap: StyleProp<ViewStyle> = !sideways
    ? styles.wrap
    : editMode
      ? [styles.wrap, styles.wrapLand]
      : [styles.wrap, styles.wrapLandPlay, { height: Math.max(150, land.body.size.h) }];

  return (
    <View style={wrap} {...(sideways ? land.stage : null)}>
      <VideoLayer
        video={media.videoButton.shown ? video : null}
        covered={land.covered}
        clock={play.clock}
        time={time}
        rate={settings.rate}
        volume={settings.volume}
        hasMusic={Boolean(audio.uri)}
        musicOff={beat.clicksOnly}
        syncing={media.syncing}
        onSyncing={media.setSyncing}
        onPatch={stageVideo.patch}
        onReplace={media.chooseVideo}
        onTakeSound={canEdit ? () => media.askSound(video) : null}
        onRemove={stageVideo.remove}
      >
        {view.view3d ? (
          <Formation3DView
            {...both}
            onSelect={pick3d}
            onSelectArea={editMode ? pickArea : undefined}
            onDragMove={editable ? moves.drag : undefined}
            onDragEnd={moves.dragEnd}
            onCurveMove={editable ? moves.bend : undefined}
            onCurveEnd={moves.dragEnd}
            onCurveLongPress={moves.reshape}
          />
        ) : (
          <Stage
            {...both}
            view={stageView}
            flipped={view.flipped}
            mirrored={!editMode && view.mirrored}
            editable={editable}
            multiSelectMode={editMode && selection.adding}
            markMode={marks.on}
            selectedMarkId={marks.selectedId}
            onSelectionChange={choose}
            onDragMove={moves.drag}
            onDragEnd={moves.dragEnd}
            onCurveMove={moves.bend}
            onCurveEnd={moves.dragEnd}
            onCurveLongPress={moves.reshape}
            onDancerMenu={editMode && !marks.on ? openDancerMenu : undefined}
            onStageMenu={editMode && !marks.on ? openStageMenu : undefined}
            onSelectMark={marks.select}
            onAddMark={marks.press}
            onMoveMark={marks.move}
            onMoveMarkEnd={marks.moveEnd}
          />
        )}

        {/* 전체 보기 · 마킹 중에도 보인다 */}
        <LiveBeat
          time={time}
          grid={beat.countGrid}
          display={beat.display}
          enabled={beat.enabled}
          bpm={doc.bpm}
          marked={beat.enabled && (beat.metronome || beat.musicOff)}
          onOpen={editor.show.beat}
        />

        {full ? (
          <>
            <FocusName
              index={now.index}
              count={now.count}
              label={now.label}
              note={now.note}
              moving={now.moving}
              time={time}
              leaveMs={now.leaveMs}
              narrow={narrow}
            />
            <FocusPlay
              index={now.index}
              count={now.count}
              moving={now.moving}
              playing={playing}
              counting={play.counting}
              waiting={play.waiting}
              time={time}
              endMs={play.endMs}
              tight={width <= 420}
              onPrev={now.selectPrevious}
              onNext={now.selectNext}
              onTogglePlay={transport.toggle}
              onScrub={now.scrub}
            />
          </>
        ) : null}

        {!full && !marks.on ? (
          <NowName
            index={now.index}
            count={now.count}
            label={now.label}
            moving={now.moving}
            memo={!editMode && !tall ? memo : null}
            onRename={editMode ? editor.show.rename : undefined}
          />
        ) : null}

        {/* 폰 세로는 무대 아래 줄에 있어 전체 보기에서만. 좁은 화면에서는 떠 있는 막대에 자리를 내준다 */}
        {(wide || full || (!tall && !editMode)) && !(floatingBar && narrow) ? (
          <StageZoom
            view={stageView}
            flat={!view.view3d}
            full={full}
            lift={full ? FOCUS_LIFT : undefined}
            onFull={full ? exitFull : enterFull}
          />
        ) : null}

        {floatingBar}

        {/* 끄는 동안은 옮길 자리를 가리지 않게 숨긴다 */}
        {now.note && !full && !edits.held?.hide ? <NowNote text={now.note} low={beat.counted && narrow} /> : null}

        {play.countInDisplay != null ? <CountInNumber value={play.countInDisplay} /> : null}
      </VideoLayer>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, position: "relative" },
  // 폰 가로: 편집은 남은 높이를 채우고, 재생은 스크롤 칸의 높이를 그대로 쓴다
  wrapLand: { minHeight: 150 },
  wrapLandPlay: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
});
