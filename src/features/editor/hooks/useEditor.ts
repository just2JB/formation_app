import { useEffect, useMemo, useState } from "react";
import { noteEditor, useHelper } from "@/features/helper/helper";
import { useCovered } from "@/lib/hooks/useCovered";
import { useEvent } from "@/lib/hooks/useEvent";
import { useLatest } from "@/lib/hooks/useLatest";
import { useAwake } from "@/lib/media/useAwake";
import { formationTimes, totalDurationMs } from "@/model/formationModel";
import { useBeatSettings } from "../beat/useBeatSettings";
import { useTempoEditor } from "../beat/useTempoEditor";
import type { QuickAnchor } from "../playback/QuickButtons";
import { usePlayback } from "../playback/usePlayback";
import { usePlaybackSettings } from "../playback/usePlaybackSettings";
import { useTransport } from "../playback/useTransport";
import type { EditorMode, OpenedDoc } from "../types";
import { hasPath } from "../stage/stageLayout";
import { useEditorShortcuts, type ShortcutContext } from "../ui/pointerInput";
import { useStageVideo } from "../video/useStageVideo";
import { useDancerEdits } from "./useDancerEdits";
import { useDancerMoves } from "./useDancerMoves";
import { useEditorScreen } from "./useEditorScreen";
import { useEdits } from "./useEdits";
import { useFormationEdits } from "./useFormationEdits";
import { useLandscape } from "./useLandscape";
import { useLinkedAudio } from "./useLinkedAudio";
import { useMarks } from "./useMarks";
import { useMedia } from "./useMedia";
import { usePose } from "./usePose";
import { useSave } from "./useSave";
import { useSelection } from "./useSelection";
import { useStageNow } from "./useStageNow";
import { useViewOptions } from "./useViewOptions";
import { useWindows } from "./useWindows";

export type EditorProps = {
  id: string;
  initialMode: EditorMode;
  /** 불러온 대형 (EditorScreen 이 다 불러온 뒤에 편집기를 그린다) */
  opened: OpenedDoc;
  /** 클라우드에서 지워졌거나 더는 볼 수 없는 대형이다 */
  onLost?: (problem: string) => void;
};

export type EditorState = ReturnType<typeof useEditor>;

/**
 * 편집기의 상태와 할 일: 일마다 나눈 훅(hooks/ · playback/ · beat/ · video/)을 서로 이어 준다. 배치는 Editor.tsx 가 한다.
 * 재생 위치(play.time)는 상태가 아니라 구독하는 값이라, 재생하는 동안에도 대형이 바뀔 때만 다시 그린다.
 */
export function useEditor({ id, initialMode, opened, onLost }: EditorProps) {
  const screen = useEditorScreen();
  /** 폰 가로 배치. 전체 보기에서는 무대만 남긴다 */
  const sideways = screen.landscape && !screen.full;

  /* 문서 */
  const [canEdit, setCanEdit] = useState(opened.cloud?.canEdit ?? true);
  const [chosenMode, setMode] = useState(initialMode);
  const mode = canEdit ? chosenMode : "play";
  const editMode = mode === "edit";
  const edits = useEdits(opened.doc, canEdit);
  const { doc } = edits;
  const times = useMemo(() => formationTimes(doc), [doc]);

  /* 재생 */
  const settings = usePlaybackSettings();
  const beat = useBeatSettings(doc);
  const audio = useLinkedAudio({ id, opened, edits });
  const stageVideo = useStageVideo(id);
  const { video } = stageVideo;
  const play = usePlayback(audio.uri, totalDurationMs(doc), {
    grid: beat.countGrid,
    metronome: beat.metronome,
    musicOff: beat.musicOff,
    clickVolume: beat.clickVolume,
    countdownSec: settings.countdownSec,
    countInBeats: settings.countInBeats,
    volume: settings.volume,
    rate: settings.rate,
    soundSync: settings.soundSync,
    tailMs: video ? Math.max(0, video.durationMs - video.offsetMs) : 0,
    fetching: audio.loading,
  });
  const { playing, counting } = play;
  useAwake(playing || counting);

  /* 무대 */
  const view = useViewOptions(mode);
  const selection = useSelection(doc.dancers);
  const now = useStageNow({ doc, times, play, view, editMode });
  const transport = useTransport(play, now.scrub);
  /** 대형 하나에 멈춰 있어 고칠 수 있다 */
  const still = editMode && !playing && !counting && now.settled;
  /** 칸에 맞추기 */
  const [snap, setSnap] = useState(true);
  const toggleSnap = useEvent(() => setSnap((on) => !on));
  const marks = useMarks({ edits, editMode, snap, view3d: view.view3d });
  const editable = still && !marks.on;

  /* 고치기 */
  const windows = useWindows();
  const { open, close } = windows;
  const moves = useDancerMoves({ edits, now, selection, snap, editable: still });
  const pose = usePose({ edits, index: now.editIndex, selection, view3d: view.view3d, ready: editable });
  const dancers = useDancerEdits({ edits, editMode, selection });
  const formations = useFormationEdits({
    edits,
    goTo: now.goTo,
    askHold: (index) => open("prompt", { kind: "hold", index }),
  });
  const tempo = useTempoEditor({
    getDoc: () => edits.doc,
    onPatch: (patch) => edits.commit({ ...edits.doc, ...patch }),
    getTimeMs: play.time.get,
    endMs: play.endMs,
    audioUri: audio.uri,
  });

  /* 저장 · 음원과 영상 */
  const save = useSave({
    id,
    opened,
    edits,
    device: audio.device,
    onShow: (next, device) => {
      play.pause();
      edits.reset(next);
      audio.setDevice(device);
      selection.clear();
      now.reload(next);
    },
    onCanEdit: setCanEdit,
    onLost,
  });
  const media = useMedia({
    audio,
    stageVideo,
    play,
    canEdit,
    clicksOnly: beat.clicksOnly,
    askSource: (x, y) => open("videoSource", { x, y }),
  });
  const deck = useHelper((helper) => helper.deck);
  const land = useLandscape({ on: sideways, makeRoom: sideways && (media.syncing || deck === "down"), open: deck === "up" });

  const switchMode = useEvent((next: EditorMode) => {
    // 모드마다 무대 크기가 다른 배치에선 화면을 처음으로. 폰 세로는 무대가 같은 자리라 보던 화면 그대로
    // (좌우 반전은 재생 모드에만 있어서 켜져 있으면 처음으로)
    if (!screen.tall || view.mirrored) screen.stageView.reset();
    now.stopMotion();
    marks.stop();
    selection.clear();
    close("dancerMenu");
    pose.close();
    setMode(next);
  });
  const startMarking = useEvent(() => {
    selection.clear();
    view.flatten();
    marks.start();
  });
  const unpick = useEvent(() => selection.clear());
  /** 젤리가 안내할 버튼이 보이게 */
  const calm = useEvent(() => {
    play.pause();
    marks.stop();
    view.flatten();
    unpick();
    if (now.moving) now.select(now.index);
  });
  /** 휠 동선을 보여 주는 버튼: 다음 대형으로 가는 길, 없으면 이전 대형에서 온 길 */
  const { index, formation } = now;
  const [came, goes] = [doc.formations[index - 1], doc.formations[index + 1]];
  const bends = useMemo(
    () => (hasPath(formation.positions, goes?.positions) ? "next" : hasPath(came?.positions, formation.positions) ? "ghost" : null),
    [came, formation, goes],
  );
  const people = doc.dancers.length;
  useEffect(() => noteEditor({ canEdit, people, view3d: view.view3d, bends, calm, unpick }), [canEdit, people, view.view3d, bends, calm, unpick]);
  // 다른 앱에서 파일을 열면 편집기 위로 플레이어가 올라온다
  useCovered(() => {
    play.pause();
    close("dancerMenu", "quick", "card", "add", "count", "playback", "videoSource");
  });
  /** 들어보기: 박자 카운트 · 메트로놈을 켜고, 시작 카운트 없이 지금 위치부터 */
  const listen = useEvent(() => {
    beat.setEnabled(true);
    beat.setMetronome(true);
    play.playNow();
  });

  /** 창 열기 (늘 같은 함수) */
  const openNote = useEvent(() => open("note", now.formation.id));
  const openRename = useEvent(() => open("prompt", { kind: "name", id: now.formation.id }));
  const openCard = useEvent((index: number, x: number, y: number) => {
    now.pick(index);
    open("card", { index, x, y });
  });
  const openDancer = useEvent((x: number, y: number) => open("dancerMenu", { ids: selection.ids, x, y }));
  const show = useMemo(
    () => ({
      title: () => open("prompt", { kind: "title" }),
      backups: () => open("backups"),
      dancers: () => open("dancers"),
      stage: () => open("stage"),
      /** 지금 대형의 이름 */
      rename: openRename,
      note: openNote,
      card: openCard,
      /** 고른 사람들의 댄서 메뉴 */
      dancer: openDancer,
      add: (anchor: QuickAnchor) => open("add", anchor),
      /** 고른 사람들만 프리셋으로 */
      arrange: () => open("preset", "selection"),
      sound: () => open("playback", "playback"),
      beat: () => open("playback", "beat"),
      count: (anchor: QuickAnchor) => open("count", anchor),
    }),
    [open, openRename, openNote, openCard, openDancer],
  );

  // 단축키 (웹 빌드에서만)
  useEditorShortcuts(
    useLatest<ShortcutContext>({
      doc,
      editMode,
      stageEditable: still,
      selected: selection.ids,
      hasClipboard: moves.canPaste,
      flipped: view.flipped,
      markMode: marks.on,
      selectedMarkId: marks.selectedId,
      focusMode: screen.full,
      currentIndex: now.index,
      moving: now.moving,
      select: selection.set,
      selectMark: marks.select,
      stopMarking: marks.stop,
      exitFocus: screen.exitFull,
      togglePlay: transport.toggle,
      rewind: transport.rewind,
      undo: edits.undo,
      redo: edits.redo,
      copy: moves.copy,
      paste: moves.paste,
      removeSelected: dancers.remove,
      changeSpacing: moves.changeSpacing,
      nudge: moves.nudge,
      nudgeMark: marks.nudge,
      removeMark: marks.remove,
      selectFormation: now.select,
    }),
  );

  return {
    screen,
    sideways,
    land,
    canEdit,
    mode,
    editMode,
    switchMode,
    edits,
    save,
    play,
    transport,
    settings,
    beat,
    tempo,
    listen,
    audio,
    stageVideo,
    media,
    now,
    bends,
    view,
    snap,
    toggleSnap,
    selection,
    /** 사람을 고칠 수 있다 (대형 하나에 멈췄고 마킹 중이 아니다) */
    editable,
    moves,
    pose,
    dancers,
    formations,
    marks,
    startMarking,
    windows,
    show,
  };
}
