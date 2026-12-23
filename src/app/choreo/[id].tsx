import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg from "react-native-svg";
import { errorMessage } from "@/api/client";
import { ActionPill } from "@/components/ActionPill";
import { AddFormationModal } from "@/components/AddFormationModal";
import { BackupPanel, type BackupSource } from "@/components/BackupPanel";
import { BeatDock } from "@/components/BeatDock";
import { CountInSettings, countInShown } from "@/components/CountInSettings";
import { CountInNumber } from "@/components/CountInNumber";
import { DancerMenu } from "@/components/DancerMenu";
import { DancerPanelModal } from "@/components/DancerPanelModal";
import { EditorSheet } from "@/components/EditorSheet";
import { FOCUS_LIFT, FocusName, FocusPlay } from "@/components/FocusOverlay";
import { ExportSheet } from "@/components/ExportSheet";
import { FormationCardMenu, type CardAction } from "@/components/FormationCardMenu";
import { FormationNoteModal } from "@/components/FormationNoteModal";
import { MarkBar } from "@/components/MarkBar";
import { MarkGlyph } from "@/components/MarkGlyph";
import { ModeSwitch } from "@/components/ModeSwitch";
import { MovingTag } from "@/components/MovingTag";
import { OptionSheet } from "@/components/OptionSheet";
import { PlaybackBeatModal, type PlaybackTab } from "@/components/PlaybackBeatModal";
import { PlayIcon } from "@/components/PlayIcon";
import { PopMenu } from "@/components/PopMenu";
import { PosePanel } from "@/components/PosePanel";
import { Formation3DView } from "@/components/Formation3DView";
import { PresetModal } from "@/components/PresetModal";
import {
  CountInButton,
  LoopQuickButton,
  QuickPopover,
  RateQuickButton,
  VolumeButton,
  type QuickAnchor,
  type QuickKind,
  type QuickState,
} from "@/components/QuickControls";
import { SelectionBar } from "@/components/SelectionBar";
import {
  Stage,
  type CurveBend,
  type CurveWhich,
  type Dancer,
  type FacingRing,
  type Point,
  type StageSpec,
} from "@/components/Stage";
import { StageSettingsModal } from "@/components/StageSettingsModal";
import { TextPrompt } from "@/components/TextPrompt";
import { Timeline } from "@/components/Timeline";
import { TrackDecoder } from "@/components/TrackDecoder";
import { VideoLayer, videoSoundOn } from "@/components/VideoLayer";
import { ZoomValue } from "@/components/ZoomValue";
import { shareFile } from "@/lib/exportFile";
import { dropKept, type CloudDoc } from "@/lib/cloudChoreo";
import { deleteInCloud, saveToDevice, trashNote } from "@/lib/cloudCopy";
import { deleteLocalAudioFile, pickLocalAudio, soundFromVideo } from "@/lib/localAudio";
import { listBackups, type BackupEntry } from "@/lib/localBackups";
import type { StageVideo } from "@/lib/localVideo";
import { useEditorShortcuts, type ShortcutContext } from "@/lib/pointerInput";
import {
  deleteChoreography,
  deleteVersion,
  getChoreography,
  restoreVersion,
  saveChoreography,
  saveVersion,
  type Choreography,
} from "@/lib/localChoreo";
import { askChoice, confirmAsk, tell } from "@/lib/dialogs";
import { STAGE_ZOOM_STEP, createStageView } from "@/lib/stageView";
import { colors, radius } from "@/lib/theme";
import type { SaveFailure } from "@/lib/saveError";
import { SAVE_LABEL, isStuck, useAutosave, type SaveState } from "@/lib/useAutosave";
import { useCloudAudio } from "@/lib/useCloudAudio";
import { useCloudDoc } from "@/lib/useCloudDoc";
import { useComments } from "@/lib/useComments";
import { useEditorLayout } from "@/lib/useEditorLayout";
import { useBarInsets } from "@/lib/useKeyboardInset";
import { usePlayback } from "@/lib/usePlayback";
import { useStageVideo } from "@/lib/useStageVideo";
import { useTempoEditor, type TempoChange, type TempoPatch } from "@/lib/useTempoEditor";
import { BEAT_DISPLAYS, SETTINGS, useSavedFlag, useSavedSetting } from "@/lib/useSavedSetting";
import {
  MARK_COLORS,
  MARK_MAX,
  MARK_SHAPES,
  MAX_FORMATIONS,
  NAME_MAX,
  RATE_PRESETS,
  TITLE_MAX,
  addDancers,
  addMark,
  clampToStage,
  countInLabel,
  duplicateFormation,
  easeInOut,
  formationLabel,
  formationTimes,
  formatRate,
  formatTime,
  gridCount,
  gridIndexAt,
  gridTime,
  insertFormation,
  interpolatePositions,
  markObject,
  moveFormation,
  pickDoc,
  removeDancers,
  removeFormation,
  removeMark,
  renameFormation,
  resizeStage,
  scaleSpacing,
  setCurve,
  setFormationCenter,
  setFormationTiming,
  setMarks,
  setNote,
  setPose,
  setPositions,
  sharedPose,
  snapPoint,
  stageShape,
  splitCurve,
  stateAt,
  tempoGrid,
  totalDurationMs,
  updateDancers,
  updateMark,
} from "@/model/formationModel";
import { isCloudId } from "@/model/cloudDraft";
import { SoundError } from "@/model/videoSound";
import useEditorHistory from "@/model/useEditorHistory";

type Formation = {
  id: string;
  name: string;
  holdMs: number;
  note?: string;
  centerId?: string | null;
  positions: Record<string, Point>;
  curves?: Record<string, CurveBend>;
};
type Doc = {
  title: string;
  audioAssetId: string | null;
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: TempoChange[];
  stage: StageSpec;
  dancers: Dancer[];
  formations: Formation[];
};

type Prompt =
  | { kind: "title" }
  | { kind: "formationName"; index: number }
  | { kind: "hold"; index: number }
  | { kind: "dancerName"; id: string }
  | { kind: "addDancer" }
  | null;

const HOLD_STEP_MS = 500;
const JUMP_ANIM_MS = 350;
const TWEEN_MS = 380;
const EMPTY_IDS: string[] = [];

/** 영상에서 음원을 떼지 못했을 때. quiet: 영상을 넣으면서 저절로 뗀 것이라, 소리가 없는 영상이면 알리지 않는다 */
function tellNoSound(error: unknown, quiet = false) {
  const reason = error instanceof SoundError ? error.reason : null;
  if (reason === "none") {
    if (!quiet) tell("소리가 없는 영상이에요", "소리가 있는 영상이나 음원 파일을 골라 주세요.");
  } else if (reason === "format") {
    tell("이 영상에서는 음원을 떼지 못해요", "폰으로 찍은 mp4 · mov 영상이면 돼요. 다른 영상을 고르거나 음원 파일을 따로 불러와 주세요.");
  } else {
    tell("영상에서 음원을 떼지 못했어요", "저장 공간이 넉넉한지 확인한 뒤 다시 해 주세요.");
  }
}
const sortedKey = (ids: string[]) => [...ids].sort().join(",");
const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** 자동 저장: 바뀐 뒤 이만큼 멈추면. 클라우드는 웹과 같게 */
const DEVICE_SAVE_MS = 400;
const CLOUD_SAVE_MS = 1000;
/** 연결이 끊겨 못 보낸 저장을 다시 해 보는 간격 */
const CLOUD_RETRY_MS = 10000;

/** 저장이 막혔을 때 백업 창 위에 보이는 까닭 */
const SAVE_HELP: Record<SaveFailure, string> = {
  error: "저장하지 못했어요.",
  offline: "서버에 연결하지 못했어요. 고친 내용은 이 기기에 남아 있고, 연결되면 저절로 저장돼요.",
  signin: "로그인이 풀렸어요. 고친 내용은 이 기기에 남아 있고, 다시 로그인하면 저장돼요.",
  conflict: "다른 사람이 이 대형을 먼저 수정했어요.",
  denied: "이 대형을 편집할 권한이 없어졌어요. 고친 내용은 기기 대형으로 남길 수 있어요.",
  gone: "클라우드에서 지워진 대형이에요. 고친 내용은 기기 대형으로 남길 수 있어요.",
  invalid: "저장할 수 없는 내용이 있거나 대형이 너무 커요. 대형 수나 메모를 줄인 뒤 다시 저장해 주세요.",
};

type LinkedAudio = { localAudioUri: string | null; localAudioName: string | null };
const NO_AUDIO: LinkedAudio = { localAudioUri: null, localAudioName: null };

type DancerMenuState = { ids: string[]; x: number; y: number } | null;

/**
 * 웹 useDismissOutside 그대로: 고른 사람이 있을 때 이 칸(도구 줄 · 타임라인 · 재생 바 · 아래 옵션)을 누르면 고르기를 푼다.
 * 누름은 그대로 아래 버튼으로 간다 (capture 에서 false). 무대 · 고른 사람 칸 · 메뉴 · 창은 이 칸 밖이라 그대로.
 */
function DismissZone({
  onDismiss,
  style,
  children,
}: {
  onDismiss: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  return (
    <View
      style={style}
      onStartShouldSetResponderCapture={() => {
        onDismiss();
        return false;
      }}
    >
      {children}
    </View>
  );
}

/**
 * 폰 가로: 고른 사람 띠가 떠 있는 동안 타임라인(손잡이까지)을 서서히 감추고 누름도 받지 않는다
 * (웹 23-mobile-selection.css .fmEditor--selDocked .fmTlDock · opacity 0.2s ease)
 */
// react-native-web 은 pointerEvents "none" 안의 "box-none" 자식이 다시 눌리므로, 다 사라지면 웹에선 아예 감춘다
const WEB_HIDDEN = Platform.OS === "web" ? ({ visibility: "hidden" } as unknown as ViewStyle) : null;
const TlFade = React.memo(function TlFade({
  hidden,
  bottom,
  children,
}: {
  hidden: boolean;
  bottom: number;
  children: React.ReactNode;
}) {
  const [anim] = useState(() => new Animated.Value(hidden ? 0 : 1));
  const [gone, setGone] = useState(hidden);
  const boxStyle = useMemo(
    () => [styles.tlDock, { bottom, opacity: anim }, gone && hidden ? WEB_HIDDEN : null],
    [bottom, anim, gone, hidden],
  );
  useEffect(() => {
    if (!hidden) setGone(false);
    const run = Animated.timing(anim, {
      toValue: hidden ? 0 : 1,
      duration: 200,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => {
      if (finished && hidden) setGone(true);
    });
    return () => run.stop();
  }, [hidden, anim]);
  return (
    <Animated.View style={boxStyle} pointerEvents={hidden ? "none" : "box-none"} aria-hidden={hidden}>
      {children}
    </Animated.View>
  );
});

/**
 * 폰: 고른 사람 메뉴를 편집기 맨 아래(재생바 · 타임라인 자리)에 덮어 띄우는 칸 (웹 SelDock · .fmSelDock).
 * 무대 크기는 그대로라 끄는 중에 고른 사람이 바뀌어도 무대가 줄었다 늘었다 하지 않는다.
 * 닫힐 때도 마지막 모습을 0.18초 남겨 아래로 내려가며 사라진다 (재생바가 툭 튀어나오지 않게).
 * strip: 폰 가로(낮은 화면)에선 한 줄 띠 (웹 .fmSelDock--strip)
 */
const SEL_DOCK_MS = 180;
// memo: 끄는 프레임마다 편집기가 다시 그려져도 (children 이 같으면) 다시 그리지 않는다
const SelDock = React.memo(function SelDock({
  open,
  strip,
  children,
}: {
  open: boolean;
  strip: boolean;
  children: React.ReactNode;
}) {
  const { height: H } = useWindowDimensions();
  const lastRef = useRef(children);
  if (open) lastRef.current = children;
  const [shown, setShown] = useState(open);
  const [anim] = useState(() => new Animated.Value(0));
  // 애니메이션 노드는 한 번만 만든다 (그릴 때마다 새 interpolate 면 네이티브 애니메이션 그래프를 매번 다시 잇는다)
  const [translateY] = useState(() => anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }));
  const boxStyle = useMemo(
    () => [
      strip ? styles.selDockStrip : [styles.selDock, { minHeight: Math.min(240, H * 0.42), maxHeight: H * 0.62 }],
      { opacity: anim, transform: [{ translateY }] },
    ],
    [strip, H, anim, translateY],
  );
  useEffect(() => {
    if (open) setShown(true);
    // 웹 fmSelDockIn 0.18s ease-out · fmSelDockOut 0.18s ease-in (투명 · 16px 아래)
    const run = Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: SEL_DOCK_MS,
      easing: open ? Easing.out(Easing.ease) : Easing.in(Easing.ease),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
    return () => run.stop();
  }, [open, anim]);
  if (!open && !shown) return null;
  const body = open ? children : lastRef.current;
  return (
    <Animated.View
      pointerEvents={open ? "auto" : "none"}
      style={boxStyle}
    >
      {strip ? (
        body
      ) : (
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      )}
    </Animated.View>
  );
});

type JumpState = {
  from: Record<string, Point>;
  t0: number;
  curves: Record<string, CurveBend> | null;
};

export default function EditorScreen() {
  const router = useRouter();
  // 웹 NARROW_QUERY: 폰 가로(LAND_QUERY)는 폭이 넓어도 폰 배치 · 고른 사람 칸은 한 줄 띠 (21-landscape.css)
  const { width, wide, land: landscapeStrip } = useEditorLayout();
  // 시스템 막대를 비킨다. 가로 폰은 노치 · 둥근 모서리가 양옆에 오므로 좌우도.
  // SafeAreaView 를 쓰지 않는다: 댄서 메뉴에서 이름을 쓸 때 키보드 높이만큼 무대가 줄어든다 (useBarInsets 설명)
  const bars = useBarInsets();
  const screenStyle = useMemo(
    () => [
      styles.screen,
      { paddingBottom: bars.bottom },
      landscapeStrip && { paddingLeft: bars.left, paddingRight: bars.right },
    ],
    [bars.bottom, bars.left, bars.right, landscapeStrip],
  );
  // ───────── 폰 가로 (21-landscape.css): 타임라인 손잡이 · 스크롤 본문 크기 ─────────
  // 웹 tlDown: 타임라인을 접었는지 (처음엔 편 상태)
  const [tlDown, setTlDown] = useState(false);
  const [tlAnim] = useState(() => new Animated.Value(0));
  const [tlHeight] = useState(() => new Animated.Value(0));
  // 노드는 한 번만 만든다: 접힘(0~1) × 타임라인 높이만큼 아래로 내려 재생 줄 뒤로 숨긴다
  const [tlSlideStyle] = useState(() => ({ transform: [{ translateY: Animated.multiply(tlAnim, tlHeight) }] }));
  useEffect(() => {
    // 웹 .fmTlDock: grid-template-rows 0.24s ease
    const run = Animated.timing(tlAnim, {
      toValue: tlDown ? 1 : 0,
      duration: 240,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start();
    return () => run.stop();
  }, [tlDown, tlAnim]);
  const toggleTl = useCallback(() => setTlDown((d) => !d), []);
  const [landTlH, setLandTlH] = useState(0);
  const onTlLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      tlHeight.setValue(h);
      setLandTlH(Math.round(h));
    },
    [tlHeight],
  );
  /** 가로 본문 안에서 무대 칸의 아래 끝 */
  const [landStageEnd, setLandStageEnd] = useState(0);
  const onLandStageLayout = useCallback(
    (e: LayoutChangeEvent) => setLandStageEnd(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height)),
    [],
  );
  const [landViewH, setLandViewH] = useState(0);
  const [landContentH, setLandContentH] = useState(0);
  const [landDockH, setLandDockH] = useState(0);
  const onLandScrollLayout = useCallback((e: LayoutChangeEvent) => setLandViewH(Math.round(e.nativeEvent.layout.height)), []);
  const onLandContentSize = useCallback((_w: number, h: number) => setLandContentH(Math.round(h)), []);
  const onLandDockLayout = useCallback((e: LayoutChangeEvent) => setLandDockH(Math.round(e.nativeEvent.layout.height)), []);
  // 무대를 누르고 있는 손가락 (있으면 본문 스크롤을 멈춘다)
  const stageFingersRef = useRef(new Set<number>());
  const [stageTouching, setStageTouching] = useState(false);
  const onStageTouchStart = useCallback((e: GestureResponderEvent) => {
    const ne = e.nativeEvent;
    for (const t of ne.changedTouches?.length ? ne.changedTouches : [ne]) stageFingersRef.current.add(Number(t.identifier));
    setStageTouching(true);
  }, []);
  const onStageTouchEnd = useCallback((e: GestureResponderEvent) => {
    const ne = e.nativeEvent;
    const set = stageFingersRef.current;
    for (const t of ne.changedTouches?.length ? ne.changedTouches : [ne]) set.delete(Number(t.identifier));
    // 화면에 남은 손가락이 없으면 (놓친 끝 알림이 있어도) 비운다
    if ((ne.touches?.length ?? 0) === 0) set.clear();
    if (set.size === 0) setStageTouching(false);
  }, []);
  const { id, mode: initialMode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const history = useEditorHistory(null);
  const doc = history.doc as Doc | null;
  // 기록 함수만 (늘 같은 함수). history 객체는 문서가 바뀔 때마다 새로 생겨 콜백 의존성으로 쓰면
  // 끄는 프레임마다 무대 · 타임라인 · 창 콜백이 모두 새로 만들어진다 (메모가 깨짐)
  // 보기 전용(클라우드 대형을 볼 수만 있는 사람)이면 어디서 부르든 문서를 바꾸지 않는다
  const canEditRef = useRef(true);
  const { commit: hCommit, preview: hPreview, finishPreview: hFinish } = history;
  const hist = useMemo(
    () => ({
      commit: (next: Doc) => canEditRef.current && hCommit(next),
      preview: (next: Doc) => canEditRef.current && hPreview(next),
      finishPreview: (before: Doc | null) => canEditRef.current && hFinish(before),
    }),
    [hCommit, hPreview, hFinish],
  );

  const [loadError, setLoadError] = useState<string | null>(null);
  /** 기기 대형에 연결한 음원 파일. 클라우드 대형은 문서의 audioAssetId (useCloudAudio) */
  const [deviceAudio, setDeviceAudio] = useState<LinkedAudio>(NO_AUDIO);

  // 웹과 동일: 편집 모드("edit") ↔ 재생 모드("play")
  const [chosenMode, setMode] = useState<"edit" | "play">(initialMode === "play" ? "play" : "edit");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedPositions, setCopiedPositions] = useState<Record<string, Point> | null>(null);
  const [dragBefore, setDragBefore] = useState<Doc | null>(null);
  // 사람 · 동선 끄는 중 / 머무는 시간 끄는 중 (웹 dragging: 그동안 떠 있는 선택 막대를 숨긴다. 방향 원 돌리기는 제외)
  const [dragging, setDragging] = useState(false);

  const cloudRef = useRef<Pick<ReturnType<typeof useCloudDoc>, "save" | "keep"> | null>(null);
  const onDevice = !isCloudId(id);
  // 끄는 중(사람 · 곡선 · 마킹 · 방향 원 · 대형 길이)엔 저장을 미룬다 (웹 if (dragging) return)
  const autosave = useAutosave({
    id,
    doc,
    extra: deviceAudio,
    save: (docId, next, audio) =>
      onDevice ? saveChoreography(docId, { ...(next as Doc), ...audio }) : cloudRef.current!.save(next),
    keep: onDevice ? undefined : (_, next, leaving) => cloudRef.current?.keep(next, leaving),
    delayMs: onDevice ? DEVICE_SAVE_MS : CLOUD_SAVE_MS,
    retryMs: onDevice ? undefined : CLOUD_RETRY_MS,
    paused: dragging || dragBefore != null,
  });
  const { keepLatest, saveNow, flushSave, peek } = autosave;

  /** 문서를 화면에 올린다 (처음 열 때 · 백업으로 되돌릴 때 · 서버에 더 새것이 있을 때). 되돌리기 기록은 비운다 */
  const showDoc = (loaded: Doc, audio = NO_AUDIO, unsaved = false) => {
    playback.pause();
    setJump(null);
    history.reset(loaded);
    setDeviceAudio(audio);
    setSelectedIndex((i) => Math.min(i, loaded.formations.length - 1));
    setSelectedIds([]);
    autosave.markLoaded(loaded, audio, unsaved);
    playback.seek(Math.min(timeMs, totalDurationMs(loaded)));
  };
  const showSaved = (item: Choreography) =>
    showDoc(pickDoc(item) as Doc, { localAudioUri: item.localAudioUri ?? null, localAudioName: item.localAudioName ?? null });
  const showSavedRef = useRef(showSaved);
  showSavedRef.current = showSaved;

  const cloud = useCloudDoc({
    id,
    show: (next, unsaved) => showDoc(next as Doc, NO_AUDIO, unsaved),
    peek,
    retry: () => void saveNow(),
  });
  cloudRef.current = cloud;
  const { canEdit } = cloud;
  canEditRef.current = canEdit;
  const mode = canEdit ? chosenMode : "play";

  // 이전 · 다음 대형 보기: 처음 값은 웹 그대로 (다음 대형은 재생 모드에서만 켜짐).
  // 웹은 모드를 바꿀 때마다 처음 값으로 되돌리지만, 앱은 모드마다 고른 값을 기억한다
  const [paths, setPaths] = useState({ edit: { ghost: false, next: false }, play: { ghost: false, next: true } });
  const { ghost: showGhost, next: showNext } = paths[mode];
  const toggleGhost = useCallback(() => setPaths((p) => ({ ...p, [mode]: { ...p[mode], ghost: !p[mode].ghost } })), [mode]);
  const toggleNext = useCallback(() => setPaths((p) => ({ ...p, [mode]: { ...p[mode], next: !p[mode].next } })), [mode]);
  const [snap, setSnap] = useState(true);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [view3d, setView3d] = useState(false);
  // 무대 화면 이동 · 확대 (핀치 · 빈 곳 끌기 · 줌 버튼). 무대와 줌 숫자만 다시 그리는 작은 저장소
  const [stageView] = useState(createStageView);
  const [focusMode, setFocusMode] = useState(false);
  // 가로 배치를 벗어나면 무대 손가락 기록을 비운다 (무대가 다시 그려져 끝 알림이 안 올 수 있음)
  const landLayout = landscapeStrip && !focusMode;
  // 폰 세로: 편집 · 재생 모드가 같은 뼈대를 쓴다
  const tall = !wide && !landscapeStrip;
  useEffect(() => {
    stageFingersRef.current.clear();
    setStageTouching(false);
  }, [landLayout]);

  // 대형 ↔ 대형 클릭 전환 시 경로 따라 이동하는 350ms 점프 애니메이션 (웹 FormationEditor.jsx 그대로)
  const [jump, setJump] = useState<JumpState | null>(null);
  const [jumpProgress, setJumpProgress] = useState(1);
  const [tween, setTween] = useState<{ from: Record<string, Point>; t0: number } | null>(null);
  const [tweenProgress, setTweenProgress] = useState(1);

  // 마킹 · 사물 편집
  const [markMode, setMarkMode] = useState(false);
  const [markTool, setMarkTool] = useState<{ shape: string; color: string }>({
    shape: MARK_SHAPES[0].value,
    color: MARK_COLORS[0],
  });
  const [selectedMarkId, setSelectedMarkId] = useState<string | null>(null);

  // 재생 · 박자 옵션 (이 기기에 기억한다)
  const [countdownSec, setCountdownSec] = useSavedSetting(SETTINGS.countdown);
  const [countInBeats, setCountInBeats] = useSavedFlag(SETTINGS.countInBeats);
  const [beatEnabled, setBeatEnabled] = useSavedFlag(SETTINGS.beat);
  const [beatDisplay, setBeatDisplay] = useSavedSetting(SETTINGS.beatDisplay);
  const [flashOne, setFlashOne] = useSavedFlag(SETTINGS.flashOne);
  const [metronome, setMetronome] = useSavedFlag(SETTINGS.metronome);
  const [musicOff, setMusicOff] = useSavedFlag(SETTINGS.musicOff);
  const [clickVolume, setClickVolume] = useSavedSetting(SETTINGS.clickVolume);
  const [volume, setVolume] = useSavedSetting(SETTINGS.volume);
  const [rate, setRate] = useSavedSetting(SETTINGS.rate);

  // 모달들
  const [prompt, setPrompt] = useState<Prompt>(null);
  /** 대형 추가 메뉴 (누른 + 버튼 자리) */
  const [addAnchor, setAddAnchor] = useState<QuickAnchor | null>(null);
  /** 빈 무대 오른쪽 버튼 메뉴 (웹 빌드) */
  const [stageMenu, setStageMenu] = useState<{ point: { x: number; y: number }; x: number; y: number } | null>(null);
  const openStageMenu = useCallback((point: { x: number; y: number }, x: number, y: number) => setStageMenu({ point, x, y }), []);
  const [presetTarget, setPresetTarget] = useState<"new" | "selection" | null>(null);
  const [dancerPanelOpen, setDancerPanelOpen] = useState(false);
  const [stageSettingsOpen, setStageSettingsOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  // 내보내기 창: 넓은 화면에서 창이 뜰 자리 (머리글 아래)
  const [exportTop, setExportTop] = useState<number | null>(null);
  const [cardMenu, setCardMenu] = useState<{ index: number; x: number; y: number } | null>(null);
  const screenRef = useRef<ComponentRef<typeof View>>(null);
  // 재생 · 박자 창: 열려 있으면 처음 보일 탭
  const [playbackOpen, setPlaybackOpen] = useState<PlaybackTab | null>(null);
  const openBeat = useCallback(() => setPlaybackOpen("beat"), []);
  /** 시작 카운트 작은 창 (누른 단추 자리) */
  const [countAnchor, setCountAnchor] = useState<QuickAnchor | null>(null);
  // 재생 줄 말풍선 (배속 · 구간 반복 · 볼륨)
  const [quick, setQuick] = useState<QuickState>(null);
  // 댄서 꾹 누르기 메뉴 (웹 dancerMenu: { ids, x, y })
  const [dancerMenu, setDancerMenu] = useState<DancerMenuState>(null);
  // 3D 설정을 연 사람들 (고른 사람이 바뀌면 닫힘, 웹 poseKey)
  const [poseKey, setPoseKey] = useState<string | null>(null);

  // 기기 대형 열기 (클라우드 대형은 useCloudDoc)
  useEffect(() => {
    if (!onDevice) return undefined;
    let alive = true;
    getChoreography(id)
      .then((item) => {
        if (!alive) return;
        if (item) showSavedRef.current(item);
        else setLoadError("대형을 찾지 못했어요.");
      })
      .catch(() => alive && setLoadError("대형을 불러오지 못했어요."));
    return () => {
      alive = false;
    };
  }, [id, onDevice]);
  const deviceBackups = useMemo<BackupSource<BackupEntry>>(
    () => ({
      list: () => listBackups(id),
      save: (label) => saveVersion(id, label),
      remove: (entry) => deleteVersion(id, entry),
      restore: async (entry) => showSavedRef.current(await restoreVersion(id, entry)),
    }),
    [id],
  );

  /** 클라우드 대형의 음원: 기기로 받아 둔 파일 */
  const cloudAudio = useCloudAudio({
    choreoId: id,
    enabled: !onDevice,
    owner: cloud.owner,
    assetId: doc?.audioAssetId ?? null,
    onAttach: (audioAssetId) => {
      const d = ctxRef.current.doc;
      if (d) hist.commit({ ...d, audioAssetId });
      return Boolean(d);
    },
  });
  const { localAudioUri, localAudioName } = onDevice
    ? deviceAudio
    : { localAudioUri: cloudAudio.uri, localAudioName: cloudAudio.name };

  const cloudComments = useComments({ id, enabled: cloud.online, flushSave });
  const comments = onDevice ? null : cloudComments;

  const times = useMemo(() => (doc ? formationTimes(doc) : []), [doc]);
  const timelineDoc = dragBefore ?? doc;
  const timelineTimes = useMemo(() => (timelineDoc ? formationTimes(timelineDoc) : []), [timelineDoc]);
  const tempoMarks = useMemo(
    () => (timelineDoc ? timelineDoc.tempoChanges.map((c) => ({ atMs: c.atMs, bpm: c.bpm })) : []),
    [timelineDoc],
  );
  const grid = useMemo(
    () => (doc?.bpm ? tempoGrid(doc.bpm, doc.beatOffsetMs, doc.tempoChanges) : null),
    [doc?.bpm, doc?.beatOffsetMs, doc?.tempoChanges],
  );
  /** 무대에 같이 띄우는 영상 */
  const { video, busy: videoBusy, pick: pickVideo, patch: patchVideo, remove: removeVideo } = useStageVideo(id);
  const videoShown = Boolean(video && !video.hidden);
  const [videoSyncing, setVideoSyncing] = useState(false);
  useEffect(() => {
    if (!videoShown) setVideoSyncing(false);
  }, [videoShown]);
  // 폰 가로에서는 타임라인이 무대 아래쪽을 덮으므로, 영상을 맞추는 동안 접어 두었다가 되돌린다
  const makeRoom = landLayout && videoSyncing;
  const tlDownRef = useRef(tlDown);
  tlDownRef.current = tlDown;
  useEffect(() => {
    if (!makeRoom) return undefined;
    const before = tlDownRef.current;
    setTlDown(true);
    return () => setTlDown(before);
  }, [makeRoom]);
  /** 영상에서 음원을 떼는 중 */
  const [soundBusy, setSoundBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  /** 영상 고를 곳 메뉴 */
  const [videoSource, setVideoSource] = useState<{ x: number; y: number } | null>(null);
  const playback = usePlayback(localAudioUri, doc ? totalDurationMs(doc) : 0, {
    grid: beatEnabled ? grid : null,
    metronome,
    musicOff,
    clickVolume,
    countdownSec,
    countInBeats,
    volume,
    rate,
    tailMs: video ? Math.max(0, video.durationMs - video.offsetMs) : 0,
    fetching: cloudAudio.loading,
  });
  const { playing, counting, waiting, timeMs } = playback;
  // 재생 함수 중 늘 같은 것만 콜백 의존성으로 (playback 객체는 그릴 때마다 새로 생긴다)
  const { seek: pbSeek, pause: pbPause, scrub: pbScrub, playNow: pbPlayNow } = playback;
  const pauseRef = useRef(pbPause);
  pauseRef.current = pbPause;

  const live = useMemo(() => (doc ? stateAt(doc, timeMs, times) : null), [doc, timeMs, times]);
  useEffect(() => {
    if (playing && live && live.index !== selectedIndex) setSelectedIndex(live.index);
  }, [playing, live, selectedIndex]);

  useEffect(() => {
    if (!jump) return undefined;
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - jump.t0) / JUMP_ANIM_MS);
      setJumpProgress(p);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setJump(null);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [jump]);

  useEffect(() => {
    if (!tween) return undefined;
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - tween.t0) / TWEEN_MS);
      setTweenProgress(p);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setTween(null);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [tween]);

  // 곡이 시작하기 전 박은 세지 않고, 첫 8카운트 앞의 박은 몇 번째인지 비운다 (웹 beatNow)
  const beatIndex = beatEnabled && grid ? gridIndexAt(timeMs, grid) : null;
  const count =
    beatIndex != null && grid && gridTime(beatIndex, grid) >= 0
      ? (gridCount(beatIndex, grid) as { eight: number; beat: number })
      : null;
  const beatFlash = Boolean(flashOne && playing && count?.beat === 1);

  const editMode = mode === "edit";
  const index = doc ? Math.min(selectedIndex, doc.formations.length - 1) : 0;
  const activeIndex = doc ? (playing || !editMode || live?.moving ? (live?.index ?? index) : index) : 0;

  // 타임라인 기준 위치 (재생 중이거나 이동 구간에 멈춰 있으면 휜 동선 보간)
  const timelinePositions = useMemo<Record<string, Point>>(() => {
    if (!doc) return {};
    const cur = doc.formations[activeIndex] ?? doc.formations[0];
    if (!cur) return {};
    if (live?.moving && live.fromIndex != null) {
      const fromPos = doc.formations[live.fromIndex]?.positions;
      if (fromPos) {
        return interpolatePositions(fromPos, cur.positions, live.progress, cur.curves) as Record<string, Point>;
      }
    }
    return cur.positions;
  }, [doc, activeIndex, live?.moving, live?.fromIndex, live?.progress]);

  // 대형 카드 클릭 시 현재 보이는 자리 → 새 대형으로 경로를 따라 350ms 이동
  // 뒤집기 · 회전 · 붙여넣기는 0.38초 동안 자리 바뀜을 보여 준다 (웹 .fmStage--tween)
  const positions = useMemo<Record<string, Point>>(() => {
    if (jump) return interpolatePositions(jump.from, timelinePositions, jumpProgress, jump.curves) as Record<string, Point>;
    if (tween) return interpolatePositions(tween.from, timelinePositions, tweenProgress, null) as Record<string, Point>;
    return timelinePositions;
  }, [jump, jumpProgress, timelinePositions, tween, tweenProgress]);

  // 되돌리기로 사라진 사람은 고른 사람에서도 뺀다 (웹 visibleSelection)
  const dancersList = doc?.dancers;
  const poseIds = useMemo(() => {
    if (!dancersList) return EMPTY_IDS;
    const alive = new Set(dancersList.map((d) => d.id));
    const next = selectedIds.filter((x) => alive.has(x));
    return next.length === selectedIds.length ? selectedIds : next;
  }, [dancersList, selectedIds]);

  // 최신 상태를 ref에 보관해 콜백 참조를 안정화 (Stage / Timeline React.memo 유지)
  const ctxRef = useRef({
    doc,
    times,
    index,
    activeIndex,
    snap,
    playing,
    editMode,
    multiSelectMode,
    dragBefore,
    live,
    jump,
    positions,
    selectedIds,
    poseIds,
    copiedPositions,
    selectedMarkId,
    timeMs,
    view3d,
  });
  ctxRef.current = {
    doc,
    times,
    index,
    activeIndex,
    snap,
    playing,
    editMode,
    multiSelectMode,
    dragBefore,
    live,
    jump,
    positions,
    selectedIds,
    poseIds,
    copiedPositions,
    selectedMarkId,
    timeMs,
    view3d,
  };

  /** 다음에 바뀌는 자리는 지금 보이는 곳에서 부드럽게 옮겨 간다 (웹 animateNext) */
  const animateNext = useCallback(() => {
    if (ctxRef.current.playing) return;
    setTween({ from: ctxRef.current.positions, t0: Date.now() });
    setTweenProgress(0);
  }, []);

  const selectFormation = useCallback(
    (targetRaw: number) => {
      const C = ctxRef.current;
      if (!C.doc) return;
      const target = Math.min(Math.max(0, targetRaw), C.doc.formations.length - 1);
      if (target === C.activeIndex && !C.live?.moving && !C.jump) return;
      setTween(null);
      if (!C.playing) {
        // 바로 옆 대형으로 넘어갈 때는 저장된 휜 동선을 그대로 따라간다 (웹 FormationEditor.jsx 그대로)
        const settled = !C.live?.moving && !C.jump;
        const curves =
          settled && target === C.activeIndex + 1
            ? (C.doc.formations[target]?.curves ?? null)
            : settled && target === C.activeIndex - 1
              ? (C.doc.formations[C.activeIndex]?.curves ?? null)
              : null;
        setJump({ from: C.positions, t0: Date.now(), curves });
        setJumpProgress(0);
      }
      setSelectedIndex(target);
      pbSeek(C.times[target]?.arrive ?? 0);
    },
    [pbSeek],
  );

  // 타임라인 · 박자 창에서 끌어 옮기기: 재생 중이면 새 위치에서 이어 튼다 (웹 scrubByUser → handleScrub)
  const scrubByUser = useCallback(
    (ms: number) => {
      const C = ctxRef.current;
      setJump(null);
      pbScrub(ms);
      if (C.doc && !C.playing) setSelectedIndex(stateAt(C.doc, ms, C.times).index);
    },
    [pbScrub],
  );

  // 박자 창: 템포 · 구간 편집 (웹 beatProps). 늦게 끝나는 분석도 있어 늘 최신 문서에 넣는다
  const tempo = useTempoEditor({
    getDoc: () => ctxRef.current.doc,
    onPatch: (patch: TempoPatch) => {
      const d = ctxRef.current.doc;
      if (d) hist.commit({ ...d, ...patch });
    },
    getTimeMs: () => ctxRef.current.timeMs,
    endMs: playback.endMs,
    audioUri: localAudioUri,
  });
  // 들어보기: 박자 카운트 · 메트로놈을 켜고 카운트 없이 지금 위치부터 (웹 listenBeat)
  const listenBeat = useCallback(() => {
    setBeatEnabled(true);
    setMetronome(true);
    pbPlayNow();
  }, [pbPlayNow]);

  /* 사람 끌기: 웹 handleDrag 그대로 — 잡은 사람만 칸에 맞추고 같은 이동량을 무리 전체에,
   * 무리 전체가 무대 밖으로 나가지 않게 이동량을 줄인 뒤 각자 바닥 안으로 (겹쳐 뭉치지 않게) */
  const dragRef = useRef<{ before: Doc; start: Record<string, Point> } | null>(null);
  const onDragMove = useCallback(
    (moves: Record<string, Point>, grabbedId: string) => {
      const C = ctxRef.current;
      if (!C.doc) return;
      let drag = dragRef.current;
      if (!drag) {
        drag = { before: C.doc, start: C.doc.formations[C.index]?.positions ?? {} };
        dragRef.current = drag;
        setDragBefore(C.doc);
        setDragging(true);
      }
      const { stage } = drag.before;
      const ids = Object.keys(moves);
      const grabbed = drag.start[grabbedId] ?? drag.start[ids[0]];
      const moved = moves[grabbedId] ?? moves[ids[0]];
      if (!grabbed || !moved) return;
      let moveX = moved.x - grabbed.x;
      let moveY = moved.y - grabbed.y;
      if (C.snap) {
        const sp = snapPoint({ x: grabbed.x + moveX, y: grabbed.y + moveY }, stage);
        moveX = sp.x - grabbed.x;
        moveY = sp.y - grabbed.y;
      }
      const starts = ids.map((id) => drag.start[id]).filter(Boolean);
      if (starts.length === 0) return;
      const b = stageShape(stage).bounds;
      const minX = Math.min(...starts.map((q) => q.x));
      const maxX = Math.max(...starts.map((q) => q.x));
      const minY = Math.min(...starts.map((q) => q.y));
      const maxY = Math.max(...starts.map((q) => q.y));
      moveX = Math.min(b.x1 - maxX, Math.max(b.x0 - minX, moveX));
      moveY = Math.min(b.y1 - maxY, Math.max(b.y0 - minY, moveY));
      const out: Record<string, Point> = {};
      for (const id of ids) {
        const q = drag.start[id];
        // setPositions 가 각자 가장 가까운 바닥으로 (무대 아래 · 돌출 무대처럼 네모가 아닌 곳)
        if (q) out[id] = { ...q, x: q.x + moveX, y: q.y + moveY };
      }
      hist.preview(setPositions(drag.before, C.index, out));
    },
    [hist],
  );

  const onDragEnd = useCallback(() => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (drag) hist.finishPreview(drag.before);
    setDragBefore(null);
  }, [hist]);

  // 무대에서 고른 사람이 바뀔 때 (웹 handleStageSelection 그대로: 이동 구간에 멈춰 있으면 지금 대형으로)
  const onSelectionChange = useCallback(
    (ids: string[]) => {
      const C = ctxRef.current;
      setSelectedIds((cur) => (sameIds(cur, ids) ? cur : ids));
      if (C.editMode && !C.playing && C.live?.moving && ids.length > 0) selectFormation(C.activeIndex);
    },
    [selectFormation],
  );

  // 3D 무대에서 누르기 (웹 pick3d: 여러 명 고르기면 더하기 · 빼기, 빈 곳을 눌러도 고른 건 그대로)
  const pick3d = useCallback(
    (id: string | null, additive: boolean) => {
      const C = ctxRef.current;
      const multi = additive || (C.editMode && C.multiSelectMode);
      const cur = C.selectedIds;
      if (!id) return multi ? undefined : onSelectionChange(EMPTY_IDS);
      if (!multi) return onSelectionChange([id]);
      onSelectionChange(cur.includes(id) ? cur.filter((k) => k !== id) : [...cur, id]);
    },
    [onSelectionChange],
  );
  const pickArea3d = useCallback(
    (ids: string[]) => onSelectionChange([...new Set([...ctxRef.current.selectedIds, ...ids])]),
    [onSelectionChange],
  );

  // 댄서 꾹 누르기 → 그 자리 메뉴
  const openDancerMenu = useCallback((ids: string[], x: number, y: number) => setDancerMenu({ ids, x, y }), []);
  const closeDancerMenu = useCallback(() => setDancerMenu(null), []);
  // 댄서 메뉴 바깥 누르기: 누름이 시작될 때 메뉴를 닫고, 누름은 그대로 아래로 보낸다 (웹 DancerMenu.jsx pointerdown capture)
  // 재생 줄 말풍선도 같이 닫는다. 어느 것이 열려 있었는지 적어 두어, 그 버튼을 다시 누른 것이면 다시 열지 않는다
  const quickRef = useRef(quick);
  quickRef.current = quick;
  const quickClosed = useRef<QuickKind | null>(null);
  const closeMenuOnPress = useCallback(() => {
    setDancerMenu(null);
    quickClosed.current = quickRef.current?.kind ?? null;
    if (quickRef.current) setQuick(null);
    return false;
  }, []);
  const openQuick = useCallback((kind: QuickKind, anchor: QuickAnchor) => {
    const same = quickClosed.current === kind;
    quickClosed.current = null;
    if (!same) setQuick({ kind, anchor });
  }, []);
  const closeQuick = useCallback(() => setQuick(null), []);

  /* 3D 설정: 고른 사람들 가운데에 원을 띄워 돌려서 방향(45° 단위), 작은 창에서 몸 높이.
   * 평면 무대에선 댄서 메뉴의 "3D 설정"으로 연다 (고른 사람이 바뀌면 닫힘). 웹 FormationEditor.jsx 그대로 */
  const openPose = useCallback((ids: string[]) => {
    setSelectedIds(ids);
    setPoseKey(sortedKey(ids));
  }, []);
  // 3D 보기에선 고르기만 하면 설정 창이 뜨므로, 닫으면 고르기도 푼다
  const closePose = useCallback(() => {
    setPoseKey(null);
    if (ctxRef.current.view3d) setSelectedIds(EMPTY_IDS);
  }, []);
  const poseBeforeRef = useRef<Doc | null>(null);
  const rotateFacing = useCallback(
    (deg: number | null, phase: "start" | "move" | "end") => {
      const C = ctxRef.current;
      if (phase === "start") {
        if (!C.doc) return;
        poseBeforeRef.current = C.doc;
        // 돌리는 동안 타임라인 카드는 그대로 (끝나면 한 번에)
        setDragBefore(C.doc);
        return;
      }
      const before = poseBeforeRef.current;
      if (!before) return;
      if (phase === "end") {
        poseBeforeRef.current = null;
        hist.finishPreview(before);
        setDragBefore(null);
        return;
      }
      if (deg == null) return;
      hist.preview(setPose(before, C.index, C.selectedIds, { facing: deg }));
    },
    [hist],
  );

  // 끌기 시작 전 문서: ref 로 곧바로 (setState 는 그리기 전이라 빠르게 떼면 아직 null → 되돌리기 한 칸이 사라짐)
  const curveBeforeRef = useRef<Doc | null>(null);
  const onCurveMove = useCallback(
    (which: CurveWhich, dancerId: string, bend: CurveBend) => {
      const C = ctxRef.current;
      const before = curveBeforeRef.current ?? C.doc;
      if (!before) return;
      const targetIdx = which === "next" ? C.index + 1 : C.index;
      if (targetIdx < 0 || targetIdx >= before.formations.length) return;
      if (!curveBeforeRef.current) {
        curveBeforeRef.current = before;
        setDragBefore(before);
        setDragging(true);
      }
      hist.preview(setCurve(before, targetIdx, dancerId, bend));
    },
    [hist],
  );

  const onCurveEnd = useCallback(() => {
    const before = curveBeforeRef.current;
    curveBeforeRef.current = null;
    if (before) hist.finishPreview(before);
    setDragBefore(null);
    setDragging(false);
  }, [hist]);

  const onCurveLongPress = useCallback(
    (which: CurveWhich, dancerId: string, isTwoPoint: boolean) => {
      const C = ctxRef.current;
      if (!C.doc) return;
      const targetIdx = which === "next" ? C.index + 1 : C.index;
      if (targetIdx < 0 || targetIdx >= C.doc.formations.length) return;
      if (isTwoPoint) hist.commit(setCurve(C.doc, targetIdx, dancerId, null) as Doc);
      else hist.commit(splitCurve(C.doc, targetIdx, dancerId) as Doc);
    },
    [hist],
  );

  // 웹 handleMarkAdd 그대로: 고른 마킹이 있으면 먼저 고르기만 풀고, 새 마킹은 고르지 않는다
  // (도구 바꾸기는 다음에 놓을 마킹에만 — 방금 놓은 마킹을 바꾸지 않게)
  const onAddMark = useCallback(
    (point: { x: number; y: number }) => {
      const C = ctxRef.current;
      if (!C.doc || !C.editMode) return;
      if (C.selectedMarkId) {
        C.selectedMarkId = null;
        setSelectedMarkId(null);
        return;
      }
      const fixed = C.snap ? snapPoint(point, C.doc.stage) : point;
      const { doc: next } = addMark(C.doc, fixed, markTool.shape, markTool.color);
      if (next !== C.doc) hist.commit(next as Doc);
    },
    [hist, markTool.color, markTool.shape],
  );

  const markBeforeRef = useRef<Doc | null>(null);
  const onMoveMark = useCallback(
    (markId: string, point: { x: number; y: number }) => {
      const C = ctxRef.current;
      const before = markBeforeRef.current ?? C.doc;
      if (!before) return;
      if (!markBeforeRef.current) {
        markBeforeRef.current = before;
        setDragBefore(before);
        setDragging(true);
      }
      const fixed = C.snap ? snapPoint(point, before.stage) : point;
      hist.preview(updateMark(before, markId, fixed));
    },
    [hist],
  );

  const onMoveMarkEnd = useCallback(() => {
    const before = markBeforeRef.current;
    markBeforeRef.current = null;
    if (before) hist.finishPreview(before);
    setDragBefore(null);
    setDragging(false);
  }, [hist]);


  const holdBeforeRef = useRef<Doc | null>(null);
  const handleHoldPreviewStart = useCallback(() => {
    holdBeforeRef.current = ctxRef.current.doc;
    setDragging(true);
  }, []);
  const handleHoldPreview = useCallback(
    (targetIdx: number, holdMs: number) => {
      const d = ctxRef.current.doc;
      if (!d) return;
      hist.preview(setFormationTiming(d, targetIdx, { holdMs }));
    },
    [hist],
  );
  const handleHoldPreviewEnd = useCallback(() => {
    hist.finishPreview(holdBeforeRef.current);
    holdBeforeRef.current = null;
    setDragging(false);
  }, [hist]);

  const handleReorder = useCallback(
    (from: number, to: number) => {
      const d = ctxRef.current.doc;
      if (!d || from === to) return;
      const next = moveFormation(d, from, to) as Doc;
      hist.commit(next);
      setSelectedIndex(to);
      const nextTimes = formationTimes(next);
      pbSeek(nextTimes[to]?.arrive ?? 0);
    },
    [hist, pbSeek],
  );

  const duplicateAt = useCallback(
    (srcIndex: number, base?: Doc) => {
      const d = base ?? ctxRef.current.doc;
      if (!d) return;
      const next = duplicateFormation(d, srcIndex) as Doc;
      if (next === d) return tell("대형을 더 넣을 수 없어요");
      const target = srcIndex + 1;
      hist.commit(next);
      setSelectedIndex(target);
      const nextTimes = formationTimes(next);
      pbSeek(nextTimes[target]?.arrive ?? 0);
    },
    [hist, pbSeek],
  );

  const deleteAt = useCallback(
    (targetIndex: number, base?: Doc) => {
      const d = base ?? ctxRef.current.doc;
      if (!d || d.formations.length <= 1) return;
      const f = d.formations[targetIndex];
      confirmAsk(`${formationLabel(f, targetIndex)} 삭제`, "", "삭제", () => {
        hist.commit(removeFormation(d, targetIndex) as Doc);
        setSelectedIndex(Math.max(0, targetIndex - 1));
      });
    },
    [hist],
  );

  const openCardMenu = useCallback(
    (i: number, x: number, y: number) => {
      const d = ctxRef.current.doc;
      if (!d) return;
      const f = d.formations[i];
      if (!f) return;
      setSelectedIndex(i);
      setCardMenu({ index: i, x, y });
    },
    [],
  );
  /** 카드 메뉴에서 고른 일. 고치던 이름은 그 일과 한 번에 반영한다 (따로 하면 복사가 옛 이름을 쓴다) */
  const doCardAction = (i: number, action: CardAction | null, name: string | null) => {
    const cur = ctxRef.current.doc;
    if (!cur?.formations[i]) return;
    const d = name == null ? cur : (renameFormation(cur, i, name) as Doc);
    const move = (to: number) => {
      hist.commit(moveFormation(d, i, to) as Doc);
      setSelectedIndex(to);
    };
    if (action === "copy") return duplicateAt(i, d);
    if (action === "prev") return move(i - 1);
    if (action === "next") return move(i + 1);
    if (d !== cur) hist.commit(d);
    if (action === "hold") setPrompt({ kind: "hold", index: i });
    if (action === "delete") deleteAt(i, d);
  };

  const poseFormation = doc ? doc.formations[index] : null;
  const poseShared = sharedPose(poseFormation?.positions, poseIds) as { facing: number | null; level: number | null };
  const poseActive =
    Boolean(doc) &&
    editMode &&
    !playing &&
    !counting &&
    !live?.moving &&
    !jump &&
    !markMode &&
    poseIds.length > 0 &&
    (view3d || poseKey === sortedKey(poseIds));
  const poseFacing = poseShared.facing;
  const facingRing = useMemo<FacingRing | null>(
    () => (poseActive ? { ids: poseIds, facing: poseFacing, onRotate: rotateFacing } : null),
    [poseActive, poseIds, poseFacing, rotateFacing],
  );

  /* 3D 설정 창 (PC/패드: 방향 원 둘레, 폰: 아래 선택 도크 위). 메모: 무대 · 도크에 같은 요소를 넘긴다 */
  const onPoseLevel = useCallback(
    (level: number) => {
      const C = ctxRef.current;
      if (!C.doc) return;
      hist.commit(setPose(C.doc, C.index, C.poseIds, { level }));
    },
    [hist],
  );
  const poseTitle =
    poseIds.length === 1 ? (dancersList?.find((d) => d.id === poseIds[0])?.name ?? "") : `${poseIds.length}명`;
  const poseLevel = poseShared.level;
  // 폰 · 전체 보기 아님: 아래 고른 사람 칸 위에 붙인다 (웹 selDocked = narrow && !stageFocus)
  const poseDocked = !wide && !focusMode;
  const posePanel = useMemo(
    () =>
      poseActive ? (
        <PosePanel title={poseTitle} level={poseLevel} docked={poseDocked} onLevel={onPoseLevel} onClose={closePose} />
      ) : null,
    [poseActive, poseTitle, poseLevel, poseDocked, onPoseLevel, closePose],
  );

  // 무대 밖을 누르면 고르기를 푼다 (웹 useDismissOutside)
  const dismissSelection = useCallback(() => {
    if (ctxRef.current.selectedIds.length > 0) setSelectedIds(EMPTY_IDS);
  }, []);

  // 고른 사람 메뉴 "댄서 설정" → 그 버튼 위에 댄서 메뉴 (웹 onOpenDancer)
  const openDancerFromBar = useCallback(
    (x: number, y: number) => setDancerMenu({ ids: ctxRef.current.poseIds, x, y }),
    [],
  );

  // 댄서 메뉴: 닫힐 때 늦게 반영되는 이름도 최신 문서에 (메뉴를 연 뒤 바뀐 것을 덮어쓰지 않게)
  const menuColor = useCallback(
    (ids: string[], color: string) => {
      const d = ctxRef.current.doc;
      if (d) hist.commit(updateDancers(d, ids, { color }) as Doc);
    },
    [hist],
  );
  const menuRename = useCallback(
    (dancerId: string, name: string) => {
      const d = ctxRef.current.doc;
      if (!d) return;
      const next = updateDancers(d, [dancerId], { name }) as Doc;
      hist.commit(next);
      keepLatest(next);
    },
    [hist, keepLatest],
  );

  // 웹 switchMode: 고르기 · 메뉴를 닫는다. 전체 보기는 그대로 (웹 stageFocus 는 모드와 따로).
  // 재생 · 편집 무대 크기가 다른 배치에선 화면을 처음으로. 폰 세로는 무대가 같은 자리라 보던 화면 그대로
  // (좌우 반전은 재생 모드에만 있어서 켜져 있으면 처음으로)
  const switchMode = useCallback(
    (nextMode: "edit" | "play") => {
      if (!tall || mirrored) stageView.reset();
      setJump(null);
      setMarkMode(false);
      setSelectedIds(EMPTY_IDS);
      setDancerMenu(null);
      setPoseKey(null);
      setMode(nextMode);
    },
    [stageView, tall, mirrored],
  );

  /* 웹 fmBar: 제목 · 재생/편집 전환 · 되돌리기/다시 하기. 메모: 재생 · 끄는 프레임마다 헤더를 다시 설정하지 않게 */
  const docTitle = doc?.title ?? "";
  const saveLabel = SAVE_LABEL[autosave.state];
  const saveFailed = isStuck(autosave.state);
  // 저장이 막혔을 때 할 수 있는 일
  const { askConflict, owner } = cloud;
  const saveState = autosave.state;
  // 링크로 바로 열었으면 돌아갈 화면이 없다
  const leave = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/")), [router]);
  const fixSave = useMemo(() => {
    if (saveState === "conflict") return { label: "고르기", run: askConflict };
    if (saveState === "signin") return { label: "로그인", run: () => router.push("/login") };
    if (saveState !== "denied" && saveState !== "gone") return { label: "다시 저장", run: () => void saveNow() };
    return {
      label: "기기에 남기기",
      run: async () => {
        const now = ctxRef.current.doc;
        if (!owner || !now) return;
        try {
          await saveToDevice(owner, id, now.title, now as CloudDoc);
          await dropKept(owner, id);
        } catch {
          tell("기기에 저장하지 못했어요.");
          return;
        }
        markSavedRef.current();
        tell("기기 대형으로 저장했어요.");
        leave();
      },
    };
  }, [saveState, askConflict, saveNow, owner, id, router, leave]);
  // 저절로 풀리지 않는 까닭은 처음 한 번 창으로 알린다 (고칠 때마다 다시 해 보며 상태가 오가도 또 묻지 않게)
  const toldSave = useRef<SaveState>("saved");
  useEffect(() => {
    if (saveState === "saved") toldSave.current = "saved";
    if (saveState !== "signin" && saveState !== "denied" && saveState !== "gone") return;
    if (toldSave.current === saveState) return;
    toldSave.current = saveState;
    askChoice(SAVE_LABEL[saveState], SAVE_HELP[saveState], [
      { text: fixSave.label, onPress: () => void fixSave.run() },
      { text: "나중에", cancel: true },
    ]);
  }, [saveState, fixSave]);
  /** 더 저장할 것이 없는 것으로 친다 (지운 대형이 화면을 떠날 때 되살아나지 않게) */
  const markSavedRef = useRef(() => {});
  markSavedRef.current = () => autosave.markLoaded(doc, deviceAudio);
  const { undo, redo, canUndo, canRedo } = history;
  const openExport = useCallback(() => screenRef.current?.measureInWindow((_x, y) => setExportTop(y)), []);
  const exportButton = useMemo(
    () => (
      <Pressable
        onPress={openExport}
        hitSlop={6}
        style={styles.iconBtn}
        accessibilityRole="button"
        accessibilityLabel="내보내기"
      >
        <Ionicons name="share-outline" size={19} color={colors.text} />
      </Pressable>
    ),
    [openExport],
  );
  const screenOptions = useMemo(
    () => ({
      // 무대를 왼쪽 끝에서 끌면 뒤로 가기 쓸기와 겹친다 → 편집 화면에선 끈다 (뒤로는 위 버튼)
      gestureEnabled: false,
      headerTitle: () => (
        <View style={[styles.barTitleWrap, tall && { maxWidth: width - BAR_SIDES }]} onStartShouldSetResponderCapture={closeMenuOnPress}>
          <Pressable onPress={() => editMode && setPrompt({ kind: "title" })} style={{ flexShrink: 1 }}>
            <Text style={styles.barTitle} numberOfLines={1}>
              {docTitle}
            </Text>
          </Pressable>
          {!canEdit ? (
            <View style={styles.playBadge}>
              <Ionicons name="eye-outline" size={11} color={colors.bg} />
              <Text style={styles.playBadgeText}>보기 전용</Text>
            </View>
          ) : tall ? (
            <ModeSwitch mode={mode} onChange={switchMode} compact={width < 390} />
          ) : editMode ? (
            <>
              <Pressable style={styles.modeBtn} onPress={() => switchMode("play")}>
                <Ionicons name="play-circle-outline" size={14} color={colors.text} />
                <Text style={styles.modeBtnText}>재생</Text>
              </Pressable>
              {wide ? (
                <View style={styles.statusPill}>
                  <Text style={[styles.statusPillText, saveFailed && { color: colors.danger }]}>{saveLabel}</Text>
                </View>
              ) : null}
              {wide && saveFailed ? (
                <Pressable style={styles.modeBtn} onPress={fixSave.run}>
                  <Text style={styles.modeBtnText}>{fixSave.label}</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <View style={styles.playBadge}>
              <Ionicons name="play" size={10} color={colors.bg} />
              <Text style={styles.playBadgeText}>재생 모드</Text>
            </View>
          )}
        </View>
      ),
      // 폰 세로는 재생 모드에서도 같은 버튼을 같은 자리에 (되돌리기는 흐리게)
      headerRight: () =>
        canEdit && (editMode || tall) && !focusMode ? (
          <View style={styles.barRight} onStartShouldSetResponderCapture={closeMenuOnPress}>
            <View style={styles.barGroup}>
              <Pressable
                onPress={undo}
                accessibilityRole="button"
                accessibilityLabel="되돌리기"
                disabled={!canUndo || playing || !editMode}
                hitSlop={8}
                style={[styles.iconBtn, (!canUndo || playing || !editMode) && { opacity: 0.3 }]}
              >
                <Ionicons name="arrow-undo" size={18} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={redo}
                accessibilityRole="button"
                accessibilityLabel="다시 하기"
                disabled={!canRedo || playing || !editMode}
                hitSlop={8}
                style={[styles.iconBtn, (!canRedo || playing || !editMode) && { opacity: 0.3 }]}
              >
                <Ionicons name="arrow-redo" size={18} color={colors.text} />
              </Pressable>
            </View>
            {exportButton}
            <Pressable
              onPress={() => setBackupOpen(true)}
              hitSlop={6}
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel={saveFailed ? `백업 · 되돌리기 (${saveLabel})` : "백업 · 되돌리기"}
            >
              <Ionicons name="time-outline" size={19} color={colors.text} />
              {saveFailed && !wide ? <View style={styles.saveDot} /> : null}
            </Pressable>
          </View>
        ) : !editMode && !focusMode ? (
          <View style={styles.barRight}>
            {canEdit ? (
              <Pressable style={styles.modeBtn} onPress={() => switchMode("edit")}>
                <Ionicons name="create-outline" size={14} color={colors.text} />
                <Text style={styles.modeBtnText}>편집</Text>
              </Pressable>
            ) : null}
            {exportButton}
          </View>
        ) : null,
    }),
    [mode, canEdit, editMode, focusMode, docTitle, wide, tall, width, saveLabel, saveFailed, fixSave, undo, redo, canUndo, canRedo, playing, switchMode, closeMenuOnPress, exportButton],
  );

  /* 고른 사람 막대(SelectionBar memo) 콜백: 늘 같은 함수 — 끄는 프레임마다 막대가 다시 그려지지 않게 */
  const copySelected = useCallback(() => {
    const C = ctxRef.current;
    const f = C.doc?.formations[C.index];
    if (!f) return;
    const picked: Record<string, Point> = {};
    for (const dId of C.poseIds) {
      if (f.positions[dId]) picked[dId] = { ...f.positions[dId] };
    }
    if (Object.keys(picked).length > 0) setCopiedPositions(picked);
  }, []);
  // 웹 pastePositions 그대로: 그 사이 인원에서 빠진 사람은 빼고, 붙여넣은 사람들을 고른다
  const pasteCopied = useCallback(() => {
    const C = ctxRef.current;
    if (!C.doc || !C.copiedPositions) return;
    const alive = new Set(C.doc.dancers.map((d) => d.id));
    const moves = Object.fromEntries(Object.entries(C.copiedPositions).filter(([dId]) => alive.has(dId)));
    const movedIds = Object.keys(moves);
    if (movedIds.length === 0) return;
    animateNext();
    hist.commit(setPositions(C.doc, C.index, moves) as Doc);
    setSelectedIds(movedIds);
  }, [animateNext, hist]);
  const commitFromBar = useCallback((next: unknown) => hist.commit(next as Doc), [hist]);
  // 간격 · 회전 슬라이더: 끄는 동안 타임라인은 끌기 전 문서 그대로 (AGENTS 3번)
  const slideBeforeRef = useRef<Doc | null>(null);
  const onSlide = useCallback(
    (next: unknown) => {
      if (!slideBeforeRef.current) {
        slideBeforeRef.current = ctxRef.current.doc;
        setDragBefore(ctxRef.current.doc);
      }
      hist.preview(next as Doc);
    },
    [hist],
  );
  const onSlideEnd = useCallback(() => {
    const before = slideBeforeRef.current;
    slideBeforeRef.current = null;
    if (before) hist.finishPreview(before);
    setDragBefore(null);
  }, [hist]);
  const openSelectionTemplate = useCallback(() => setPresetTarget("selection"), []);
  const clearSelection = useCallback(() => setSelectedIds(EMPTY_IDS), []);

  // 폰 아래 칸 막대: 끄는 동안(timelineDoc 고정) 같은 요소라 SelDock(memo) · 막대가 다시 그려지지 않는다
  const dockedBar = useMemo(
    () =>
      wide || !timelineDoc ? null : (
        <SelectionBar
          header={posePanel}
          strip={landscapeStrip}
          doc={timelineDoc}
          index={index}
          ids={poseIds}
          canPaste={Boolean(copiedPositions)}
          onCopy={copySelected}
          onPaste={pasteCopied}
          onSlide={onSlide}
          onSlideEnd={onSlideEnd}
          onAnimate={animateNext}
          onCommit={commitFromBar}
          onOpenDancer={openDancerFromBar}
          onTemplate={openSelectionTemplate}
          onClearSelection={clearSelection}
        />
      ),
    [
      wide,
      timelineDoc,
      posePanel,
      landscapeStrip,
      index,
      poseIds,
      copiedPositions,
      copySelected,
      pasteCopied,
      onSlide,
      onSlideEnd,
      animateNext,
      commitFromBar,
      openDancerFromBar,
      openSelectionTemplate,
      clearSelection,
    ],
  );

  /* 마킹 바 (memo): 마킹을 끄는 프레임마다 다시 그려지지 않게 — 콜백은 늘 같은 함수,
   * 고른 마킹은 바에 보이는 값(모양 · 색 · 각도 · 크기)이 바뀔 때만 새 객체 */
  const marksNow = doc?.stage.marks;
  const markCount = (marksNow ?? []).length;
  const selMarkRaw = selectedMarkId ? ((marksNow ?? []).find((m) => m.id === selectedMarkId) ?? null) : null;
  const selMarkKey = selMarkRaw
    ? [selMarkRaw.id, selMarkRaw.shape, selMarkRaw.color, selMarkRaw.rot ?? 0, selMarkRaw.size ?? 1].join("|")
    : "";
  const selMarkRef = useRef(selMarkRaw);
  selMarkRef.current = selMarkRaw;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const selectedMarkView = useMemo(() => selMarkRef.current, [selMarkKey]);
  const patchSelectedMark = useCallback(
    (patch: (m: NonNullable<typeof selMarkRaw>) => Record<string, unknown> | null) => {
      const C = ctxRef.current;
      if (!C.doc || !C.selectedMarkId) return;
      const m = (C.doc.stage.marks ?? []).find((q) => q.id === C.selectedMarkId);
      if (!m) return;
      const p = patch(m);
      if (p) hist.commit(updateMark(C.doc, m.id, p) as Doc);
    },
    [hist],
  );
  const onMarkShape = useCallback(
    (shape: string) => {
      setMarkTool((t) => ({ ...t, shape }));
      patchSelectedMark(() => ({ shape }));
    },
    [patchSelectedMark],
  );
  const onMarkColor = useCallback(
    (color: string) => {
      setMarkTool((t) => ({ ...t, color }));
      patchSelectedMark(() => ({ color }));
    },
    [patchSelectedMark],
  );
  const onMarkRotate = useCallback(
    (delta: number) => patchSelectedMark((m) => ({ rot: ((((m.rot || 0) + delta) % 360) + 360) % 360 })),
    [patchSelectedMark],
  );
  const onMarkSize = useCallback((size: number) => patchSelectedMark(() => ({ size })), [patchSelectedMark]);
  const onMarkRemove = useCallback(() => {
    const C = ctxRef.current;
    if (!C.doc || !C.selectedMarkId) return;
    hist.commit(removeMark(C.doc, C.selectedMarkId) as Doc);
    setSelectedMarkId(null);
  }, [hist]);
  const onMarkDone = useCallback(() => {
    setMarkMode(false);
    setSelectedMarkId(null);
  }, []);

  // 단축키 (웹 빌드에서만). 최신 값은 아래에서 그릴 때마다 채운다
  const shortcutsRef = useRef<ShortcutContext | null>(null);
  useEditorShortcuts(shortcutsRef);
  shortcutsRef.current = null;

  if (!onDevice && (cloud.phase === "signin" || cloud.phase === "error")) {
    const signin = cloud.phase === "signin";
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{signin ? "로그인해야 볼 수 있는 클라우드 대형이에요." : cloud.problem}</Text>
        <Pressable
          style={[styles.modeBtn, { marginTop: 14 }]}
          onPress={() => (signin ? router.push("/login") : void cloud.reopen())}
          accessibilityRole="button"
        >
          <Text style={styles.modeBtnText}>{signin ? "로그인" : "다시 불러오기"}</Text>
        </Pressable>
      </View>
    );
  }
  if (loadError) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{loadError}</Text>
      </View>
    );
  }
  if (!doc) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const formation = doc.formations[index];
  // 웹 stageEditable (전체 보기에서도 편집 가능)
  const stageEditable = editMode && !playing && !counting && !live?.moving && !jump;
  const editable = stageEditable && !markMode;
  const activeFormation = doc.formations[activeIndex] ?? formation;
  const nextFormation = doc.formations[activeIndex + 1] ?? null;

  // 웹 previousPositions 그대로: 대형을 바꾸는 중이면 떠난 자리, 이동 중이 아니면 이전 대형 (재생 중 머무를 때 · 전체 보기에서도)
  const prevFormation = activeIndex > 0 ? doc.formations[activeIndex - 1] : null;
  const ghost = !showGhost ? null : jump ? jump.from : !live?.moving && prevFormation ? prevFormation.positions : null;

  // 웹 FormationEditor.jsx nextPath 그대로:
  // 이동 중이면 출발 → 도착 전체 동선 중 지나간 앞부분(easeInOut(progress))을 잘라내어 남은 경로를 표시
  const movingFrom = live?.moving && !jump && live.fromIndex != null ? doc.formations[live.fromIndex]?.positions ?? null : null;
  const nextGhost =
    !showNext || jump
      ? null
      : movingFrom
        ? activeFormation.positions
        : nextFormation?.positions ?? null;
  const nextFrom = !showNext || jump ? null : movingFrom;
  const nextStart = movingFrom ? easeInOut(live?.progress ?? 0) : 0;
  const nextCurves =
    !showNext || jump
      ? null
      : movingFrom
        ? activeFormation.curves ?? null
        : nextFormation?.curves ?? null;

  const commit = (next: Doc) => hist.commit(next);

  const startMarking = () => {
    setSelectedIds([]);
    setSelectedMarkId(null);
    setMarkMode(true);
    setView3d(false);
  };

  /* ───────── 마킹 · 사물 편집 선택 상태 ───────── */

  /* ───────── 인원 ───────── */
  // 웹 removeSelected(ids) 그대로: "OO님을 / N명을 인원에서 뺄까요?"
  const removeDancersAsk = (ids: string[]) => {
    if (!editMode || ids.length === 0) return;
    // 한 박자 뒤에 묻는다: 댄서 메뉴에서 쓰던 이름이 닫히며 반영된 최신 문서로 이름을 보여 준다
    setTimeout(() => {
      const d0 = ctxRef.current.doc;
      if (!d0) return;
      const names = d0.dancers.filter((d) => ids.includes(d.id)).map((d) => d.name);
      if (names.length === 0) return;
      const label = names.length === 1 ? `${names[0]}님을` : `${names.length}명을`;
      confirmAsk(`${label} 인원에서 뺄까요?`, "모든 대형에서 빠져요. (되돌리기 가능)", "빼기", () => {
        const d = ctxRef.current.doc;
        if (!d) return;
        hist.commit(removeDancers(d, ids) as Doc);
        setSelectedIds(EMPTY_IDS);
      });
    }, 0);
  };

  /* ───────── 같이 보는 영상 ───────── */
  const addVideo = async (from: "photos" | "files") => {
    if (playing) playback.pause();
    const added = await pickVideo(from);
    if (!added) return;
    // 음원이 있으면 영상과 시작이 다를 수 있으니 바로 맞추게 하고, 없으면 영상 소리를 음원으로 쓴다
    if (localAudioName) setVideoSyncing(true);
    else if (onDevice) await takeVideoSound(added, true);
    else if (canEdit) askVideoSound(added);
  };
  /** 영상 소리를 떼어 이 대형의 음원으로 연결한다: BPM 찾기 · 박자 카운트 · 파형을 다른 음원과 똑같이 쓴다 */
  const takeVideoSound = async (from: StageVideo, quiet = false) => {
    setSoundBusy(true);
    try {
      const sound = await soundFromVideo(from.uri, from.name);
      if (!mounted.current) {
        deleteLocalAudioFile(sound.uri);
        return;
      }
      linkAudio(sound);
      // 소리가 시작하는 장면이 음원 0초. 영상 소리는 끈다 (같은 소리가 겹치지 않게)
      patchVideo({ offsetMs: sound.startMs, sound: null });
    } catch (error) {
      if (mounted.current) tellNoSound(error, quiet);
    } finally {
      if (mounted.current) setSoundBusy(false);
    }
  };
  const askVideoSound = (from: StageVideo | null) => {
    if (!from || audioBusy) return;
    const take = () => void takeVideoSound(from);
    // 클라우드 대형의 음원은 서버에 올라간다: 영상 소리를 묻지 않고 올리지 않는다
    const upload = onDevice ? "" : "떼어 낸 소리는 이 대형의 음원으로 클라우드에 올라가요. 영상은 올리지 않고 이 기기에만 남아요.";
    if (localAudioName) {
      confirmAsk("음원을 바꿀까요?", `지금 연결된 음원 대신 이 영상의 소리를 써요.${upload && ` ${upload}`}`, "바꾸기", take);
    } else if (upload) confirmAsk("영상 소리를 음원으로 쓸까요?", upload, "음원으로 쓰기", take);
    else take();
  };
  const openVideoSource = (x: number, y: number) => {
    if (videoBusy || soundBusy) return;
    // 웹 빌드는 파일 고르기 하나뿐이다
    if (Platform.OS === "web") void addVideo("photos");
    else setVideoSource({ x, y });
  };
  const onVideoButton = (e: GestureResponderEvent) => {
    if (videoBusy || soundBusy) return;
    if (video) patchVideo({ hidden: !video.hidden });
    else openVideoSource(e.nativeEvent.pageX, e.nativeEvent.pageY);
  };
  const audioBusy = soundBusy || cloudAudio.sending != null;
  const audioFailed = playback.audioState === "error" || cloudAudio.failed;
  const videoValue = videoBusy ? "넣는 중…" : !video ? "불러오기" : video.hidden ? "숨김" : "켜짐";

  /* ───────── 로컬 음원 ───────── */
  const linkAudio = (picked: { uri: string; name: string }) => {
    // 고르거나 떼는 사이에 재생을 눌렀을 수도 있다
    if (ctxRef.current.playing) pauseRef.current();
    if (onDevice) setDeviceAudio({ localAudioUri: picked.uri, localAudioName: picked.name });
    else void cloudAudio.upload(picked);
  };
  const handlePickAudio = async () => {
    if (audioBusy || !canEdit) return;
    try {
      const picked = await pickLocalAudio(() => setSoundBusy(true));
      if (picked) linkAudio(picked);
    } catch (error) {
      if (error instanceof SoundError) tellNoSound(error);
      else tell("음원을 불러오지 못했어요");
    } finally {
      setSoundBusy(false);
    }
  };
  const handleRemoveAudio = () => {
    if (playing || waiting) playback.pause();
    if (onDevice) setDeviceAudio(NO_AUDIO);
    else commit({ ...doc, audioAssetId: null });
  };
  const handleShareAudio = async () => {
    if (!localAudioUri) return;
    try {
      await shareFile(localAudioUri, localAudioName ?? "음원");
    } catch {
      tell("음원을 보내지 못했어요.");
    }
  };
  const handleDeleteDoc = async () => {
    // 저장 전인 변경이 남아 있으면 화면을 떠날 때 저장되면서 지운 대형이 되살아난다
    await flushSave();
    try {
      if (onDevice) await deleteChoreography(id);
      else if (owner) await deleteInCloud(owner, id);
    } catch (error) {
      tell(errorMessage(error, "대형을 지우지 못했어요."));
      return;
    }
    markSavedRef.current();
    leave();
  };

  const submitPrompt = (value: string) => {
    const p = prompt;
    setPrompt(null);
    if (!p) return;
    const text = value.trim();
    if (p.kind === "title" && text) commit({ ...doc, title: text.slice(0, TITLE_MAX) });
    if (p.kind === "formationName") commit(renameFormation(doc, p.index, text) as Doc);
    if (p.kind === "dancerName" && text) commit(updateDancers(doc, [p.id], { name: text.slice(0, NAME_MAX) }) as Doc);
    if (p.kind === "addDancer" && text) {
      const names = text
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const { doc: next, addedIds } = addDancers(
        doc,
        names.map((name) => ({ name })),
      );
      commit(next as Doc);
      setSelectedIds(addedIds);
    }
    if (p.kind === "hold") {
      const sec = Number(text.replace(",", "."));
      if (Number.isFinite(sec) && sec > 0) commit(setFormationTiming(doc, p.index, { holdMs: sec * 1000 }) as Doc);
    }
  };

  // 마킹은 평면 무대에서만
  const toggle3d = () => {
    setView3d((v) => !v);
    setMarkMode(false);
    setSelectedMarkId(null);
  };

  const playLabel = playing ? "일시정지" : counting ? "카운트 취소" : "재생";
  const togglePlayOrCount = () => {
    // 박자로 셀 때는 이미 재생 중이다: 세는 도중이라도 멈춘다
    // 준비 중에 다시 누르면 취소
    if (playing || waiting) playback.pause();
    else if (counting) playback.cancelCountIn();
    else playback.play();
  };

  // 재생 중이면 처음부터 이어 튼다 (웹 rewind = handleScrub(0))
  const rewind = () => scrubByUser(0);

  // 웹 .fmZoom: − ÷1.25 · 숫자 = 전체 보기(처음 화면) · + ×1.25 · 전체 보기 버튼 = 처음 화면 + 집중 모드
  const zoomOut = () => stageView.zoomBy(1 / STAGE_ZOOM_STEP);
  const zoomIn = () => stageView.zoomBy(STAGE_ZOOM_STEP);
  const enterFocus = () => {
    stageView.reset();
    setFocusMode(true);
  };
  const exitFocus = () => {
    stageView.reset();
    setFocusMode(false);
  };

  const nudgeMark = (dx: number, dy: number) =>
    patchSelectedMark((m) => ({ x: m.x + dx, y: m.y + dy }));
  shortcutsRef.current = {
    doc,
    editMode,
    stageEditable,
    selected: poseIds,
    hasClipboard: Boolean(copiedPositions),
    flipped,
    markMode,
    selectedMarkId,
    focusMode,
    currentIndex: activeIndex,
    moving: Boolean(live?.moving),
    select: setSelectedIds,
    selectMark: setSelectedMarkId,
    stopMarking: onMarkDone,
    exitFocus,
    togglePlay: togglePlayOrCount,
    rewind,
    undo,
    redo,
    copy: copySelected,
    paste: pasteCopied,
    removeSelected: removeDancersAsk,
    changeSpacing: (factor) => {
      if (!stageEditable || poseIds.length < 2) return;
      const next = scaleSpacing(doc, index, poseIds, factor) as Doc;
      if (next !== doc) commit(next);
    },
    nudge: (dx, dy) => {
      const moves: Record<string, Point> = {};
      for (const dId of poseIds) {
        const p = formation.positions[dId];
        if (p) moves[dId] = clampToStage({ x: p.x + dx, y: p.y + dy }, doc.stage);
      }
      commit(setPositions(doc, index, moves) as Doc);
    },
    nudgeMark,
    removeMark: onMarkRemove,
    selectFormation,
  };

  // 다음 대형으로 움직이기 시작할 때까지 남은 초. 이동 중이거나 마지막 대형이면 없음
  const secondsToNext =
    focusMode && !live?.moving && activeIndex < doc.formations.length - 1 && times[activeIndex]
      ? Math.max(0, Math.ceil((times[activeIndex].end - timeMs) / 1000))
      : null;

  const currentNote = activeFormation.note ?? "";
  /** 지금 대형에 메모나 댓글이 있다 */
  const hasMemo = Boolean(currentNote) || Boolean(comments?.commented.has(activeFormation.id));
  const memoLabel = comments ? "메모 · 댓글" : "메모";
  const memoShown = canEdit || hasMemo || Boolean(comments);
  const canBeatCount = Boolean(beatEnabled && doc.bpm);
  const { unit: countUnit, value: countShown } = countInShown(countdownSec, canBeatCount && countInBeats);
  const loopReady = playback.loop.start != null && playback.loop.end != null && playback.loop.end > playback.loop.start + 100;
  // 웹 editSelShown = stageEditable && !markMode && 고른 사람 1명 이상 && !playing
  const selShown = stageEditable && !markMode && poseIds.length > 0;
  // 폰은 아래 칸(전체 보기 땐 무대 위에 떠서), PC/패드는 무대 위에 떠서 · 끄는 동안 숨김 (웹 !dragging)
  const selDocked = selShown && !wide && !focusMode;
  const selFloating = selShown && (wide || focusMode) && !dragging;
  // 좁은 화면(< 600)에선 떠 있는 막대가 있을 때 줌 알약을 숨긴다 (23-mobile-selection.css)
  // 폰 세로는 두 모드 모두 무대 아래 줄에 줌이 있어, 무대 위 알약은 전체 보기에서만
  const stageZoomShown = (wide || focusMode || (!tall && !editMode)) && !(selFloating && width < 600);
  // 폰 가로 배치 (21-landscape.css). 전체 보기는 무대만 남긴다
  const land = landLayout;

  // ───────── 화면 조각: 세로 폰 · PC/패드 · 폰 가로(21-landscape.css)가 같은 조각을 서로 다르게 쌓는다 ─────────
  // 웹 fmTools: 편집 모드 무대 위 도구 줄 (이전 대형 · 다음 대형 · 칸에 맞추기 · 다중 선택)
  // 마킹 중에도 그대로 (웹 .fmTools 는 편집 모드면 늘 보임: 칸에 맞추기를 마킹 중에도 바꿀 수 있게).
  // 폰 세로는 웹과 달리 재생 모드에도 둔다: 앞의 셋은 같은 자리, 뒤의 둘만 모드에 따라 바뀐다
  const toolsEl = (editMode || tall) && !focusMode ? (
    <DismissZone onDismiss={dismissSelection}>
    <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={styles.toolsScroll} contentContainerStyle={[styles.toolsRow, land && styles.toolsRowLand]}>
      <ToolToggle
        icon="cube-outline"
        label="3D"
        on={view3d}
        onPress={toggle3d}
      />
      <ToolToggle
        icon="layers-outline"
        label="이전 대형"
        on={showGhost}
        onPress={toggleGhost}
      />
      <ToolToggle
        icon="arrow-forward-circle-outline"
        label="다음 대형"
        on={showNext}
        onPress={toggleNext}
      />
      {editMode ? (
        <>
          <ToolToggle
            icon="grid-outline"
            label="칸에 맞추기"
            on={snap}
            onPress={() => setSnap((v) => !v)}
          />
          <ToolToggle
            icon="checkmark-done-outline"
            label="다중 선택"
            on={multiSelectMode}
            onPress={() => setMultiSelectMode((v) => !v)}
          />
        </>
      ) : (
        <>
          <ToolToggle
            icon="swap-horizontal-outline"
            label="좌우 반전"
            on={mirrored}
            onPress={() => setMirrored((m) => !m)}
          />
          <ToolToggle
            icon="swap-vertical-outline"
            label="관객 위로"
            on={flipped}
            onPress={() => setFlipped((f) => !f)}
          />
        </>
      )}
    </ScrollView>
    </DismissZone>
  ) : null;

  // 마킹 · 사물 편집 바: 전체 보기에서도 (웹 MarkBar 는 .fmStageWrap 안이라 그대로 보인다)
  const markBarEl = markMode ? (
    <MarkBar
      tool={markTool}
      selected={selectedMarkView}
      count={markCount}
      max={MARK_MAX}
      onShape={onMarkShape}
      onColor={onMarkColor}
      onRotate={onMarkRotate}
      onSize={onMarkSize}
      onRemove={onMarkRemove}
      onDone={onMarkDone}
    />
  ) : null;

  // 웹 fmStageWrap: 검은 무대 + 왼쪽 아래 대형 이름 + 오른쪽 위 카운트/전체 보기 + PC/패드 줌 & 플로팅 선택바
  // 폰 가로: 편집은 남은 높이를 채우고(웹 calc(100dvh - 176px)), 재생은 스크롤 칸 높이 그대로(calc(100dvh - 100px)), 둘 다 최소 150
  const stageWrapStyle = !land
    ? styles.stageWrap
    : editMode
      ? [styles.stageWrap, styles.stageWrapLandEdit]
      : [styles.stageWrap, styles.stageWrapLandPlay, { height: Math.max(150, landViewH) }];
  /** 펴 둔 타임라인(손잡이 포함)이 무대 아래쪽을 덮은 높이 */
  const stageCovered = land && !tlDown && landTlH > 0 ? Math.max(0, landStageEnd - (landViewH - landTlH - TL_HANDLE_H)) : 0;
  const stageEl = (
    <View
      style={stageWrapStyle}
      onLayout={land ? onLandStageLayout : undefined}
      onTouchStart={land ? onStageTouchStart : undefined}
      onTouchEnd={land ? onStageTouchEnd : undefined}
      onTouchCancel={land ? onStageTouchEnd : undefined}
    >
      <VideoLayer
        video={video && !video.hidden ? video : null}
        covered={stageCovered}
        clock={playback.clock}
        timeMs={timeMs}
        rate={rate}
        volume={volume}
        hasMusic={Boolean(localAudioUri)}
        musicOff={musicOff && canBeatCount}
        syncing={videoSyncing}
        onSyncing={setVideoSyncing}
        onPatch={patchVideo}
        onReplace={openVideoSource}
        onTakeSound={canEdit ? () => askVideoSound(video) : null}
        onRemove={removeVideo}
      >
        {view3d ? (
          <Formation3DView
            stage={doc.stage}
            dancers={doc.dancers}
            positions={positions}
            ghost={ghost}
            curves={jump ? null : activeFormation.curves ?? null}
            nextGhost={nextGhost}
            nextFrom={nextFrom}
            nextCurves={nextCurves}
            selectedIds={poseIds}
            onSelect={pick3d}
            onDragMove={stageEditable ? onDragMove : undefined}
            onDragEnd={onDragEnd}
            onSelectArea={editMode ? pickArea3d : undefined}
            onCurveMove={editable ? onCurveMove : undefined}
            onCurveEnd={onCurveEnd}
            onCurveLongPress={onCurveLongPress}
            facingRing={facingRing}
            facingPanel={poseDocked ? null : posePanel}
            beatFlash={beatFlash}
          />
        ) : (
          <Stage
            stage={doc.stage}
            dancers={doc.dancers}
            positions={positions}
            ghost={ghost}
            curves={jump ? null : activeFormation.curves ?? null}
            nextGhost={nextGhost}
            nextFrom={nextFrom}
            nextStart={nextStart}
            nextCurves={nextCurves}
            selectedIds={poseIds}
            view={stageView}
            flipped={flipped}
            mirrored={!editMode && mirrored}
            editable={editable}
            multiSelectMode={editMode && multiSelectMode}
            markMode={markMode}
            selectedMarkId={selectedMarkId}
            beatFlash={beatFlash}
            onSelectionChange={onSelectionChange}
            onDragMove={onDragMove}
            onDragEnd={onDragEnd}
            onCurveMove={onCurveMove}
            onCurveEnd={onCurveEnd}
            onCurveLongPress={onCurveLongPress}
            onDancerMenu={editMode && !markMode ? openDancerMenu : undefined}
            onStageMenu={editMode && !markMode ? openStageMenu : undefined}
            facingRing={facingRing}
            facingPanel={poseDocked ? null : posePanel}
            onSelectMark={setSelectedMarkId}
            onAddMark={onAddMark}
            onMoveMark={onMoveMark}
            onMoveMarkEnd={onMoveMarkEnd}
          />
        )}

        {/* 웹 .fmStageWrap 안: 전체 보기 · 마킹 중에도 보인다 */}
        <BeatDock
          eight={count && count.eight >= 1 ? count.eight : null}
          beat={count?.beat ?? null}
          display={BEAT_DISPLAYS[beatDisplay][0]}
          enabled={beatEnabled}
          bpm={doc.bpm}
          marked={beatEnabled && (metronome || musicOff)}
          onOpen={openBeat}
        />

        {focusMode ? (
          <>
            <FocusName
              index={activeIndex}
              count={doc.formations.length}
              label={formationLabel(activeFormation, activeIndex)}
              note={currentNote}
              moving={Boolean(live?.moving)}
              secondsToNext={secondsToNext}
              narrow={width < 600}
            />
            <FocusPlay
              index={activeIndex}
              count={doc.formations.length}
              moving={Boolean(live?.moving)}
              playing={playing}
              counting={counting}
              waiting={waiting}
              timeMs={timeMs}
              endMs={playback.endMs}
              tight={width <= 420}
              onPrev={() => selectFormation(activeIndex - 1)}
              onNext={() => selectFormation(live?.moving ? activeIndex : activeIndex + 1)}
              onTogglePlay={togglePlayOrCount}
              onScrub={scrubByUser}
            />
          </>
        ) : null}

        {/* 웹 fmPlayer__name: 무대 왼쪽 아래 지금 대형 번호 · 이름 */}
        {!focusMode && !markMode ? (
          <View style={styles.stageNameBar} pointerEvents="box-none">
            <View style={styles.stageNamePill}>
              <Text style={styles.stageNameIdx}>
                {activeIndex + 1}
                <Text style={styles.stageNameTotal}> / {doc.formations.length}</Text>
              </Text>
              <Text style={styles.stageNameText} numberOfLines={1}>
                {formationLabel(activeFormation, activeIndex)}
              </Text>
              {live?.moving ? <MovingTag /> : null}
            </View>
            {!editMode && !tall && memoShown ? (
              <Pressable style={styles.playerMemoBtn} onPress={() => setNoteOpen(true)} accessibilityRole="button" accessibilityLabel={memoLabel}>
                <Ionicons name="chatbubble-outline" size={15} color={colors.text} />
                {hasMemo ? <View style={styles.redDot} /> : null}
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* 무대 오른쪽 아래 줌 + 전체 보기 알약 (웹 FormationStage.jsx .fmZoom 그대로) */}
        {stageZoomShown ? (
          <View style={[styles.stageZoomFloat, focusMode && { bottom: FOCUS_LIFT }]}>
            {/* 3D 는 두 손가락으로 확대하고 숫자가 없다 (웹 .fmZoom 은 평면 무대 안에만 있다) */}
            {view3d ? null : (
              <>
                <Pressable style={styles.stageZoomBtn} onPress={zoomOut} accessibilityLabel="축소">
                  <Ionicons name="remove" size={16} color={colors.text} />
                </Pressable>
                <Pressable style={styles.stageZoomValBtn} onPress={stageView.reset} accessibilityHint="무대 전체 보기">
                  <ZoomValue store={stageView} style={styles.stageZoomVal} />
                </Pressable>
                <Pressable style={styles.stageZoomBtn} onPress={zoomIn} accessibilityLabel="확대">
                  <Ionicons name="add" size={16} color={colors.text} />
                </Pressable>
              </>
            )}
            <Pressable
              style={[styles.stageZoomBtn, focusMode && styles.zoomBtnOn]}
              onPress={focusMode ? exitFocus : enterFocus}
              accessibilityLabel={focusMode ? "원래 화면으로" : "무대 전체 보기"}
            >
              <Ionicons name={focusMode ? "contract-outline" : "scan-outline"} size={15} color={focusMode ? colors.bg : colors.text} />
            </Pressable>
          </View>
        ) : null}

        {/* PC/패드: 무대 하단 중앙 떠 있는 SelectionBar (12-selection.css) */}
        {selFloating ? (
          <SelectionBar
            floating
            lift={focusMode ? FOCUS_LIFT : undefined}
            doc={timelineDoc!}
            index={index}
            ids={poseIds}
            canPaste={Boolean(copiedPositions)}
            onCopy={copySelected}
            onPaste={pasteCopied}
            onSlide={onSlide}
            onSlideEnd={onSlideEnd}
            onAnimate={animateNext}
            onCommit={commitFromBar}
            onOpenDancer={openDancerFromBar}
            onTemplate={openSelectionTemplate}
            onClearSelection={clearSelection}
          />
        ) : null}

        {/* 지금 대형 메모 (웹 .fmStageNote). 웹은 편집 모드에선 재생 중에만 띄우지만, 앱은 멈춰 있을 때도 띄운다.
            끄는 동안은 숨겨서 옮길 자리를 가리지 않게. 좁은 화면에선 카운트 자리 아래로: 숫자가 나올 때마다
            오르내리지 않게 카운트가 켜져 있는지로 정한다 */}
        {currentNote && !focusMode && !dragging ? (
          <View style={[styles.stageNotePill, canBeatCount && beatDisplay !== 3 && width < 600 && { top: 50 }]} pointerEvents="none">
            <Text style={styles.stageNoteText}>{currentNote}</Text>
          </View>
        ) : null}

        {playback.countInDisplay != null ? <CountInNumber value={playback.countInDisplay} /> : null}
      </VideoLayer>
    </View>
  );

  // 인원 · 무대 설정 · 메모 (+ 폰 줌) 줄은 마킹 중에도 그대로 (웹 .fmDeck)
  const dancersPill = <ActionPill icon="people-outline" label={`인원 ${doc.dancers.length}`} onPress={() => setDancerPanelOpen(true)} />;
  const stageSettingsPill = <ActionPill icon="resize-outline" label="무대 설정" onPress={() => setStageSettingsOpen(true)} />;
  const memoPill = memoShown ? <ActionPill icon="chatbubble-outline" label={memoLabel} dot={hasMemo} onPress={() => setNoteOpen(true)} /> : null;
  const videoPill = (
    <ActionPill
      icon="videocam-outline"
      label={videoBusy ? "영상 넣는 중…" : "영상"}
      on={videoShown}
      busy={videoBusy}
      onPress={onVideoButton}
      accessibilityLabel={videoBusy ? "영상 넣는 중" : !video ? "영상 불러오기" : video.hidden ? "영상 보기" : "영상 숨기기"}
    />
  );
  // 3D 는 두 손가락으로 확대하므로 전체 보기만 (폰 세로)
  const phoneZoomBox = view3d && !tall ? null : (
    <View style={styles.zoomBox}>
      {view3d ? null : (
        <>
          <Pressable style={styles.zoomBtn} onPress={zoomOut} accessibilityRole="button" accessibilityLabel="축소">
            <Text style={styles.zoomBtnText}>−</Text>
          </Pressable>
          <Pressable onPress={stageView.reset}>
            <ZoomValue store={stageView} style={styles.zoomVal} />
          </Pressable>
          <Pressable style={styles.zoomBtn} onPress={zoomIn} accessibilityRole="button" accessibilityLabel="확대">
            <Text style={styles.zoomBtnText}>+</Text>
          </Pressable>
        </>
      )}
      <Pressable style={styles.zoomBtn} onPress={enterFocus} accessibilityRole="button" accessibilityLabel="무대 전체 보기">
        <Ionicons name="scan-outline" size={14} color={colors.text} />
      </Pressable>
    </View>
  );
  const actionsDeckEl = (
    <View style={[styles.actionsDeck, land && styles.actionsDeckLand]}>
      {wide ? (
        /* PC/패드: 인원 · 무대 설정 · 메모 한 줄 (20-memo-mobile.css @media min-width: 900px) */
        <View style={styles.actionsRow}>
          {dancersPill}
          {stageSettingsPill}
          {memoPill}
          {videoPill}
        </View>
      ) : land ? (
        /* 폰 가로 (21-landscape.css): .fmActions__break 숨김 · 메모 order 0 → 인원 · 무대 설정 · 메모 · 줌 한 줄 */
        <View style={styles.actionsRow}>
          {dancersPill}
          {stageSettingsPill}
          {memoPill}
          {videoPill}
          {phoneZoomBox}
        </View>
      ) : (
        /* 폰 세로 (웹과 다름): 윗줄은 두 모드가 같고 아랫줄만 바뀐다. 높이가 같아 무대 · 타임라인이 움직이지 않는다 */
        <>
          <View style={styles.actionsRow}>
            {memoPill}
            {videoPill}
            {phoneZoomBox}
          </View>
          {editMode ? (
            <View style={styles.actionsRow}>
              {dancersPill}
              {stageSettingsPill}
            </View>
          ) : (
            <View style={styles.actionsRow}>
              <RateQuickButton pill rate={rate} onOpen={openQuick} />
              <LoopQuickButton pill on={playback.loop.on} onOpen={openQuick} />
              <CountInButton pill text={countInLabel(countShown, countUnit)} on={countShown > 0} onOpen={setCountAnchor} />
            </View>
          )}
        </>
      )}
    </View>
  );

  const phoneTimelineEl = (
    <Timeline
      stage={timelineDoc!.stage}
      dancers={timelineDoc!.dancers}
      formations={timelineDoc!.formations}
      commented={comments?.commented}
      times={timelineTimes}
      endMs={playback.endMs}
      timeMs={timeMs}
      playing={playing}
      selectedIndex={activeIndex}
      canEdit={editMode && !playing && !markMode}
      loop={playback.loop}
      tempoMarks={tempoMarks}
      beatGrid={beatEnabled ? grid : null}
      onSeek={scrubByUser}
      onSelect={selectFormation}
      onAdd={setAddAnchor}
      addDisabled={doc.formations.length >= MAX_FORMATIONS}
      onCardMenu={openCardMenu}
      onReorder={handleReorder}
      onHoldPreviewStart={handleHoldPreviewStart}
      onHoldPreview={handleHoldPreview}
      onHoldPreviewEnd={handleHoldPreviewEnd}
    />
  );

  // 음원 버튼 글자: 못 불러왔거나 기다리는 중이면 그 상태를 (웹 AudioBar statusText)
  const audioText = soundBusy
    ? "음원 떼는 중…"
    : cloudAudio.sending != null
      ? `올리는 중 ${Math.round(cloudAudio.sending * 100)}%`
    : cloudAudio.loading
      ? "음원 받는 중…"
    : audioFailed
      ? "음원을 불러오지 못했어요"
      : waiting && playback.audioState === "loading"
        ? "불러오는 중…"
        : (localAudioName ?? "음원 · 옵션");

  const phoneAudioDockEl = (
    <View style={[styles.audioDock, land && styles.audioDockLand]}>
      <Text style={styles.audioTime}>
        {formatTime(timeMs)} <Text style={styles.audioTimeTotal}>/ {formatTime(playback.endMs)}</Text>
      </Text>

      <View style={styles.audioControls}>
        <Pressable
          style={[styles.rewindBtn, timeMs <= 0 && !playing && !counting && { opacity: 0.3 }]}
          disabled={timeMs <= 0 && !playing && !counting}
          onPress={rewind}
          accessibilityRole="button"
          accessibilityLabel="처음으로"
        >
          <Ionicons name="play-skip-back" size={16} color={colors.text} />
        </Pressable>
        <Pressable
          style={styles.audioPlayBtn}
          onPress={togglePlayOrCount}
          accessibilityRole="button"
          accessibilityLabel={playLabel}
        >
          <PlayIcon on={playing || counting} waiting={waiting} size={17} />
        </Pressable>
        <VolumeButton volume={volume} onVolume={setVolume} onOpen={openQuick} size={32} iconSize={16} />
      </View>

      <View style={styles.audioRight}>
        <Pressable
          style={[styles.trackBtn, Boolean(localAudioName) && styles.trackBtnOn]}
          onPress={() => setPlaybackOpen("playback")}
        >
          <Ionicons name="musical-notes" size={13} color={localAudioName ? colors.text : colors.textSub} />
          <Text style={[styles.trackName, Boolean(localAudioName) && { color: colors.text }]} numberOfLines={1}>
            {audioText}
          </Text>
          {rate !== 1 ? <Text style={styles.trackChip}>{formatRate(rate)}</Text> : null}
          {playback.loop.on ? <Ionicons name="repeat" size={12} color={colors.loop} /> : null}
        </Pressable>
      </View>
    </View>
  );

  const playTimelineEl = (
    <Timeline
      stage={timelineDoc!.stage}
      dancers={timelineDoc!.dancers}
      formations={timelineDoc!.formations}
      commented={comments?.commented}
      times={timelineTimes}
      endMs={playback.endMs}
      timeMs={timeMs}
      playing={playing}
      selectedIndex={activeIndex}
      canEdit={false}
      loop={playback.loop}
      tempoMarks={tempoMarks}
      beatGrid={beatEnabled ? grid : null}
      onSeek={scrubByUser}
      onSelect={selectFormation}
    />
  );

  const countInEl = (
    <CountInSettings
      countdownSec={countdownSec}
      onCountdownSec={setCountdownSec}
      countInBeats={countInBeats}
      onCountInBeats={setCountInBeats}
      canBeatCount={canBeatCount}
    />
  );

  // 웹 fmPlayer__transport: PC/패드 · 폰 가로 (폰 가로에선 맨 아래 칸으로 옮겨 작게: 21-landscape.css).
  // 폰 세로는 편집 모드와 같은 재생 줄(phoneAudioDockEl)을 쓴다
  const playTransportEl = (
    <View style={[styles.playerTransport, land && styles.playerTransportLand]}>
      <Text style={[styles.playerTime, land && styles.playerTimeLand]}>{formatTime(timeMs)}</Text>
      <View style={styles.playerButtons}>
        <RateQuickButton rate={rate} onOpen={openQuick} />
        <LoopQuickButton on={playback.loop.on} onOpen={openQuick} />
        <Pressable
          style={[styles.sideBtn, land && styles.sideBtnLand, timeMs <= 0 && !playing && !counting && { opacity: 0.35 }]}
          disabled={timeMs <= 0 && !playing && !counting}
          onPress={rewind}
          accessibilityRole="button"
          accessibilityLabel="처음으로"
        >
          <Ionicons name="play-skip-back" size={land ? 16 : 18} color={colors.text} />
        </Pressable>
        <Pressable
          style={[styles.bigPlayBtn, land && styles.bigPlayBtnLand]}
          onPress={togglePlayOrCount}
          accessibilityRole="button"
          accessibilityLabel={playLabel}
        >
          <PlayIcon on={playing || counting} waiting={waiting} size={land ? 20 : 24} />
        </Pressable>
        <VolumeButton volume={volume} onVolume={setVolume} onOpen={openQuick} size={land ? 34 : 40} iconSize={land ? 16 : 18} />
        <CountInButton text={countInLabel(countShown, countUnit)} on={countShown > 0} onOpen={setCountAnchor} />
        {!wide ? (
          <Pressable style={[styles.sideBtn, styles.sideBtnLand]} onPress={() => setPlaybackOpen("playback")}>
            <Ionicons name="options-outline" size={18} color={colors.textSub} />
          </Pressable>
        ) : null}
      </View>
      <Text style={[styles.playerTime, styles.playerTimeEnd, land && styles.playerTimeLand]}>{formatTime(playback.endMs)}</Text>
    </View>
  );

  // 웹 .fmPlayer__audioNote: 재생 줄 아래 안내
  const audioNoteEl =
    cloudAudio.loading ? (
      <Text style={styles.audioNote}>음원을 받는 중이에요…</Text>
    ) : audioFailed || !localAudioUri ? (
      <Text style={styles.audioNote}>
        {audioFailed
          ? "음원을 불러오지 못해 대형만 재생해요."
          : video && videoShown && videoSoundOn(video, false) && !(musicOff && canBeatCount)
            ? "연결된 음원이 없어 영상 소리로 재생해요."
            : "연결된 음원이 없어 대형만 재생해요."}
      </Text>
    ) : null;

  // 웹 fmPlayer__settings (폰 가로만 · PC/패드는 오른쪽 사이드바 · 폰 세로는 도구 줄)
  const playTilesEl = (
    <View style={styles.playerTilesGrid}>
      <PlayerTile
        icon="swap-vertical-outline"
        label="관객 방향"
        value={flipped ? "위" : "아래"}
        on={flipped}
        onPress={() => setFlipped((f) => !f)}
      />
      <PlayerTile
        icon="swap-horizontal-outline"
        label="좌우 반전"
        value={mirrored ? "켜짐" : "꺼짐"}
        on={mirrored}
        onPress={() => setMirrored((m) => !m)}
      />
      <PlayerTile
        icon="cube-outline"
        label="3D 보기"
        value={view3d ? "켜짐" : "꺼짐"}
        on={view3d}
        onPress={toggle3d}
      />
      <PlayerTile
        icon="layers-outline"
        label="이전 대형"
        value={showGhost ? "켜짐" : "꺼짐"}
        on={showGhost}
        onPress={toggleGhost}
      />
      <PlayerTile
        icon="arrow-forward-circle-outline"
        label="다음 대형"
        value={showNext ? "켜짐" : "꺼짐"}
        on={showNext}
        onPress={toggleNext}
      />
      <PlayerTile icon="videocam-outline" label="영상" value={videoValue} on={videoShown} onPress={onVideoButton} />
    </View>
  );

  return (
    <View style={styles.screen} ref={screenRef}>
    <View style={screenStyle} onStartShouldSetResponderCapture={closeMenuOnPress}>
      {/* 웹 fmBar 그대로: 제목 · 재생/편집 모드 전환 · 되돌리기/다시 하기 */}
      <Stack.Screen options={screenOptions} />

      {/* ───────── 메인 본문: wide 재생 모드는 좌(무대·타임라인·재생바) | 우(320px 설정 사이드바) ───────── */}
      <View style={[styles.bodyWrap, wide && !editMode && !focusMode && styles.bodyWrapWidePlay]}>
        <View style={styles.mainCol}>
          {land ? (
            /* ───────── 폰 가로 (21-landscape.css): 위 줄 아래는 세로 스크롤(.fmBody overflow-y: auto),
               맨 아래 재생 줄(.fmAudioDock) 위에 타임라인(.fmTlDock)을 무대를 덮어 띄우고 손잡이로 접었다 편다 ───────── */
            <>
              <ScrollView
                style={styles.landScroll}
                contentContainerStyle={styles.landScrollContent}
                // 넘칠 때만 스크롤 · 무대를 누르는 동안엔 멈춤 (iOS 는 자식이 응답자여도 스크롤이 끌기를 가로챈다)
                scrollEnabled={landContentH > landViewH + 1 && !stageTouching}
                bounces={false}
                alwaysBounceVertical={false}
                overScrollMode="never"
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                onLayout={onLandScrollLayout}
                onContentSizeChange={onLandContentSize}
              >
                {toolsEl}
                {markBarEl}
                {stageEl}
                <DismissZone onDismiss={dismissSelection}>
                  {editMode ? actionsDeckEl : <View style={styles.landTiles}>{playTilesEl}</View>}
                </DismissZone>
              </ScrollView>

              {/* 웹 .fmTlDock: 재생 줄 바로 위 (bottom: 100%). 접으면 타임라인은 아래로 숨고 손잡이만 남는다 */}
              <TlFade hidden={selDocked} bottom={landDockH}>
                <Animated.View style={tlSlideStyle} pointerEvents="box-none">
                  <View style={styles.tlHandleRow} pointerEvents="box-none">
                    <DismissZone onDismiss={dismissSelection}>
                      <Pressable
                        style={styles.tlHandle}
                        onPress={toggleTl}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={tlDown ? "타임라인 올리기" : "타임라인 내리기"}
                        accessibilityState={{ expanded: !tlDown }}
                      >
                        <Ionicons name={tlDown ? "chevron-up" : "chevron-down"} size={14} color={colors.textSub} />
                      </Pressable>
                    </DismissZone>
                  </View>
                  <DismissZone onDismiss={dismissSelection}>
                    <View style={styles.tlDockBody} onLayout={onTlLayout} aria-hidden={tlDown}>
                      {editMode ? phoneTimelineEl : playTimelineEl}
                    </View>
                  </DismissZone>
                </Animated.View>
              </TlFade>

              {/* 웹 .fmAudioDock: 맨 아래 재생 줄 (편집: AudioBar · 재생: 작은 재생 줄) */}
              <View style={styles.landDock} onLayout={onLandDockLayout}>
                <DismissZone onDismiss={dismissSelection}>
                  {editMode ? phoneAudioDockEl : <View style={styles.landPlayDock}>{playTransportEl}</View>}
                </DismissZone>
              </View>
            </>
          ) : (
            <>
              {toolsEl}
              {markBarEl}
              {stageEl}

              {/* 전체 보기에선 무대만 (재생 조절은 무대 위 알약) */}
              {focusMode ? null : (
              /* ───────── 아래 칸: 누르면 고르기를 푼다 (웹 useDismissOutside) ───────── */
              <DismissZone onDismiss={dismissSelection}>
              {!wide ? (
                /* ───────── 폰 세로: 두 모드가 같은 뼈대 (웹은 재생 모드가 따로지만, 모드를 바꿔도 자리가 그대로이게) ───────── */
                <>
                  {actionsDeckEl}
                  {phoneTimelineEl}
                  {phoneAudioDockEl}
                </>
              ) : editMode ? (
                /* ───────── PC/패드 편집 모드: AudioBar(quick 반복·배속 포함) → Timeline (FormationEditor.jsx 데스크톱 순서 그대로) ───────── */
                <>
                  {actionsDeckEl}

                  <View style={[styles.audioDock, styles.audioDockWide]}>
                    <Text style={styles.audioTime}>
                      {formatTime(timeMs)} <Text style={styles.audioTimeTotal}>/ {formatTime(playback.endMs)}</Text>
                    </Text>

                    <View style={styles.audioControls}>
                      <LoopQuickButton on={playback.loop.on} onOpen={openQuick} />
                      <Pressable
                        style={[styles.rewindBtn, timeMs <= 0 && !playing && !counting && { opacity: 0.3 }]}
                        disabled={timeMs <= 0 && !playing && !counting}
                        onPress={rewind}
                        accessibilityRole="button"
                        accessibilityLabel="처음으로"
                      >
                        <Ionicons name="play-skip-back" size={16} color={colors.text} />
                      </Pressable>
                      <Pressable
                        style={styles.audioPlayBtn}
                        onPress={togglePlayOrCount}
                        accessibilityRole="button"
                        accessibilityLabel={playLabel}
                      >
                        <PlayIcon on={playing || counting} waiting={waiting} size={17} />
                      </Pressable>
                      <VolumeButton volume={volume} onVolume={setVolume} onOpen={openQuick} size={32} iconSize={16} />
                      <RateQuickButton rate={rate} onOpen={openQuick} />
                    </View>

                    <View style={styles.audioRight}>
                      <Pressable
                        style={[styles.trackBtn, Boolean(localAudioName) && styles.trackBtnOn]}
                        onPress={() => setPlaybackOpen("playback")}
                      >
                        <Ionicons name="musical-notes" size={13} color={localAudioName ? colors.text : colors.textSub} />
                        <Text style={[styles.trackName, Boolean(localAudioName) && { color: colors.text }]} numberOfLines={1}>
                          {audioText}
                        </Text>
                        <Ionicons name="options-outline" size={13} color={colors.textSub} />
                      </Pressable>
                    </View>
                  </View>

                  <Timeline
                    stage={timelineDoc!.stage}
                    dancers={timelineDoc!.dancers}
                    formations={timelineDoc!.formations}
                    commented={comments?.commented}
                    times={timelineTimes}
                    endMs={playback.endMs}
                    timeMs={timeMs}
                    playing={playing}
                    selectedIndex={activeIndex}
                    canEdit={!playing && !markMode}
                    loop={playback.loop}
                    tempoMarks={tempoMarks}
                    beatGrid={beatEnabled ? grid : null}
                    onSeek={scrubByUser}
                    onSelect={selectFormation}
                    onAdd={setAddAnchor}
                    addDisabled={doc.formations.length >= MAX_FORMATIONS}
                    onCardMenu={openCardMenu}
                    onReorder={handleReorder}
                    onHoldPreviewStart={handleHoldPreviewStart}
                    onHoldPreview={handleHoldPreview}
                    onHoldPreviewEnd={handleHoldPreviewEnd}
                  />
                </>
              ) : (
                /* ───────── PC/패드 재생 모드(fmPlayer) 하단: 타임라인 + 큰 가운데 재생바 ───────── */
                <View style={styles.playerBottom}>
                  {playTimelineEl}
                  {playTransportEl}
                  {audioNoteEl}
                </View>
              )}
              </DismissZone>
              )}
            </>
          )}

          {/* 폰: 고른 사람 메뉴는 아래 재생바 · 타임라인 자리에 덮어서 (웹 SelDock, 무대 크기는 그대로) */}
          {!wide ? (
            <SelDock open={selDocked} strip={landscapeStrip}>
              {dockedBar}
            </SelDock>
          ) : null}
        </View>

        {/* PC/패드 재생 모드 오른쪽 320px 설정 사이드바 (07-player.css @media min-width: 900px) */}
        {wide && !editMode && !focusMode ? (
          <DismissZone onDismiss={dismissSelection} style={styles.playSidebar}>
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.playSidebarContent}>
            <Text style={styles.sideGroupTitle}>보기</Text>
            <View style={styles.sideTiles}>
              <PlayerTile
                icon="swap-vertical-outline"
                label="관객 방향"
                value={flipped ? "위" : "아래"}
                on={flipped}
                onPress={() => setFlipped((f) => !f)}
              />
              <PlayerTile
                icon="swap-horizontal-outline"
                label="좌우 반전"
                value={mirrored ? "켜짐" : "꺼짐"}
                on={mirrored}
                onPress={() => setMirrored((m) => !m)}
              />
              <PlayerTile
                icon="cube-outline"
                label="3D 보기"
                value={view3d ? "켜짐" : "꺼짐"}
                on={view3d}
                onPress={toggle3d}
              />
              <PlayerTile
                icon="layers-outline"
                label="이전 대형"
                value={showGhost ? "켜짐" : "꺼짐"}
                on={showGhost}
                onPress={toggleGhost}
              />
              <PlayerTile
                icon="arrow-forward-circle-outline"
                label="다음 대형"
                value={showNext ? "켜짐" : "꺼짐"}
                on={showNext}
                onPress={toggleNext}
              />
            </View>

            <Text style={styles.sideGroupTitle}>배속 · {formatRate(rate)}</Text>
            <View style={styles.sideChips}>
              {RATE_PRESETS.map((v: number) => {
                const on = Math.abs(rate - v) < 0.005;
                return (
                  <Pressable key={v} style={[styles.sideChip, on && styles.sideChipOn]} onPress={() => setRate(v)}>
                    <Text style={[styles.sideChipText, on && { color: colors.bg }]}>{formatRate(v)}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.sideRowBetween}>
              <Text style={styles.sideGroupTitle}>구간 반복</Text>
              <Pressable
                style={[styles.sidePill, playback.loop.on && loopReady && styles.sidePillLoop, !loopReady && { opacity: 0.4 }]}
                disabled={!loopReady}
                onPress={() => playback.setLoopOn(!playback.loop.on)}
              >
                <Text style={[styles.sidePillText, playback.loop.on && loopReady && { color: "#04121c" }]}>
                  {playback.loop.on && loopReady ? "켜짐" : "꺼짐"}
                </Text>
              </Pressable>
            </View>
            <View style={styles.sideLoopRow}>
              <Pressable style={styles.sideLoopBtn} onPress={() => playback.setLoopPoint("start")}>
                <Text style={styles.sideMeta}>시작</Text>
                <Text style={styles.sideLoopVal}>
                  {playback.loop.start != null ? formatTime(playback.loop.start) : "—"}
                </Text>
              </Pressable>
              <Pressable style={styles.sideLoopBtn} onPress={() => playback.setLoopPoint("end")}>
                <Text style={styles.sideMeta}>끝</Text>
                <Text style={styles.sideLoopVal}>
                  {playback.loop.end != null ? formatTime(playback.loop.end) : "—"}
                </Text>
              </Pressable>
              {playback.loop.start != null || playback.loop.end != null ? (
                <Pressable style={styles.sideClearBtn} onPress={playback.clearLoop}>
                  <Ionicons name="close" size={16} color={colors.textSub} />
                </Pressable>
              ) : null}
            </View>

            {countInEl}

            <Text style={styles.sideGroupTitle}>박자 · 음원 · 영상</Text>
            <View style={styles.sideTiles}>
              <PlayerTile
                icon="pulse-outline"
                label="박자 카운트"
                value={doc.bpm ? `${doc.bpm} BPM` : "설정"}
                on={Boolean(beatEnabled && doc.bpm)}
                onPress={() => setPlaybackOpen("beat")}
              />
              <PlayerTile
                icon="musical-notes"
                label="음원"
                value={localAudioName ? "연결됨" : canEdit ? "불러오기" : "없음"}
                on={Boolean(localAudioName)}
                onPress={() => (localAudioName || !canEdit ? setPlaybackOpen("playback") : void handlePickAudio())}
              />
              <PlayerTile icon="videocam-outline" label="영상" value={videoValue} on={videoShown} onPress={onVideoButton} />
            </View>

            <Text style={styles.sideGroupTitle}>더 보기</Text>
            <View style={styles.sideTiles}>
              <PlayerTile icon="share-outline" label="내보내기" on={false} onPress={openExport} />
              {localAudioUri ? (
                <PlayerTile icon="download-outline" label="음원 받기" on={false} onPress={() => void handleShareAudio()} />
              ) : null}
            </View>
          </ScrollView>
          </DismissZone>
        ) : null}
      </View>

      {/* 모달들 (닫혀 있을 때는 마운트하지 않아 재생/드래그 중 불필요한 리컨실리에이션 제거) */}
      {addAnchor ? (
        <AddFormationModal
          anchor={addAnchor}
          currentLabel={formationLabel(formation, index)}
          onDuplicateCurrent={() => duplicateAt(index)}
          onDuplicateLast={() => duplicateAt(doc.formations.length - 1)}
          onPreset={() => setPresetTarget("new")}
          onClose={() => setAddAnchor(null)}
        />
      ) : null}

      {presetTarget ? (
        <PresetModal
          visible
          doc={doc}
          basePositions={
            presetTarget === "selection"
              ? formation.positions
              : doc.formations[doc.formations.length - 1].positions
          }
          baseLabel={
            presetTarget === "selection"
              ? formationLabel(formation, index)
              : formationLabel(doc.formations[doc.formations.length - 1], doc.formations.length - 1)
          }
          flipped={flipped}
          view3d={view3d}
          onlyIds={presetTarget === "selection" ? poseIds : null}
          onConfirm={(nextPositions) => {
            if (presetTarget === "selection") {
              animateNext();
              commit(setPositions(doc, index, nextPositions) as Doc);
            } else {
              const lastIdx = doc.formations.length - 1;
              const next = insertFormation(doc, lastIdx, nextPositions, doc.formations[lastIdx].holdMs) as Doc;
              if (next === doc) return tell("대형을 더 넣을 수 없어요");
              const target = lastIdx + 1;
              commit(next);
              setSelectedIndex(target);
              const nextTimes = formationTimes(next);
              playback.seek(nextTimes[target]?.arrive ?? 0);
            }
          }}
          onClose={() => setPresetTarget(null)}
        />
      ) : null}

      {dancerPanelOpen ? (
        <DancerPanelModal
          visible
          doc={doc}
          selectedIds={poseIds}
          onSelectIds={setSelectedIds}
          onRename={(dId) => {
            setDancerPanelOpen(false);
            setPrompt({ kind: "dancerName", id: dId });
          }}
          onColor={(ids, color) => commit(updateDancers(doc, ids, { color }) as Doc)}
          onRemove={removeDancersAsk}
          onAddDancer={() => setPrompt({ kind: "addDancer" })}
          teamId={cloud.teamId}
          onAddMembers={(members) =>
            commit(addDancers(doc, members.map((m) => ({ name: m.username, memberId: m._id }))).doc as Doc)
          }
          onSetCenter={(fIdx, dancerId) => commit(setFormationCenter(doc, fIdx, dancerId) as Doc)}
          onClose={() => setDancerPanelOpen(false)}
        />
      ) : null}

      {stageSettingsOpen ? (
        <StageSettingsModal
          visible
          stage={doc.stage}
          flipped={flipped}
          onToggleFlipped={() => setFlipped((f) => !f)}
          onResize={(nextStage) => commit(resizeStage(doc, nextStage) as Doc)}
          onStartMarking={startMarking}
          onClearMarks={() => commit(setMarks(doc, []) as Doc)}
          deleteNote={
            onDevice
              ? "기기에서 바로 삭제돼요. 저장한 버전도 함께 지워져요."
              : trashNote(Boolean(video))
          }
          onDeleteDoc={() => void handleDeleteDoc()}
          onClose={() => setStageSettingsOpen(false)}
        />
      ) : null}

      {noteOpen ? (
        <FormationNoteModal
          visible
          formationId={activeFormation.id}
          index={activeIndex}
          label={formationLabel(activeFormation, activeIndex)}
          note={currentNote}
          canEdit={canEdit}
          comments={comments}
          onSave={(text) => commit(setNote(doc, activeIndex, text) as Doc)}
          onClose={() => setNoteOpen(false)}
        />
      ) : null}

      {exportTop != null ? (
        <ExportSheet doc={doc} flipped={flipped} dropTop={exportTop} onClose={() => setExportTop(null)} />
      ) : null}

      {cardMenu && doc.formations[cardMenu.index] ? (
        <FormationCardMenu
          x={cardMenu.x}
          y={cardMenu.y}
          index={cardMenu.index}
          count={doc.formations.length}
          name={doc.formations[cardMenu.index].name}
          full={doc.formations.length >= MAX_FORMATIONS}
          holdMs={doc.formations[cardMenu.index].holdMs}
          onDone={(action, name) => doCardAction(cardMenu.index, action, name)}
          onClose={() => setCardMenu(null)}
        />
      ) : null}

      {backupOpen ? (
        <EditorSheet title="백업 · 되돌리기" side="right" onClose={() => setBackupOpen(false)}>
          {isStuck(saveState) ? (
            <View style={styles.saveAlert} accessibilityRole="alert">
              <Text style={styles.saveAlertText}>{SAVE_HELP[saveState as SaveFailure]}</Text>
              <Pressable style={styles.saveAlertBtn} onPress={fixSave.run} accessibilityRole="button">
                <Text style={styles.saveAlertBtnText}>{fixSave.label}</Text>
              </Pressable>
            </View>
          ) : null}
          {onDevice ? (
            <BackupPanel source={deviceBackups} flushSave={flushSave} />
          ) : (
            <BackupPanel source={cloud.backups} flushSave={flushSave} />
          )}
        </EditorSheet>
      ) : null}

      {playbackOpen ? (
        <PlaybackBeatModal
          visible
          initialTab={playbackOpen}
          onClose={() => setPlaybackOpen(null)}
          rate={rate}
          onRate={setRate}
          loop={playback.loop}
          onLoopPoint={playback.setLoopPoint}
          onLoopToggle={playback.setLoopOn}
          onLoopClear={playback.clearLoop}
          countdownSec={countdownSec}
          onCountdownSec={setCountdownSec}
          countInBeats={countInBeats}
          onCountInBeats={setCountInBeats}
          audioName={localAudioName}
          onPickAudio={() => void handlePickAudio()}
          onRemoveAudio={handleRemoveAudio}
          onShareAudio={() => void handleShareAudio()}
          onVideoSound={video && !localAudioName ? () => askVideoSound(video) : null}
          audioBusy={audioBusy}
          audioText={soundBusy || cloudAudio.sending != null || cloudAudio.loading ? audioText : null}
          audioFailed={audioFailed}
          canEdit={canEdit}
          cloudAudio={
            onDevice
              ? null
              : {
                  list: cloudAudio.list,
                  current: doc.audioAssetId,
                  onOpen: cloudAudio.refreshList,
                  onSelect: (audioAssetId) => commit({ ...doc, audioAssetId }),
                  onRemove: cloudAudio.remove,
                  onRetry: cloudAudio.reload,
                }
          }
          beatEnabled={beatEnabled}
          onBeatEnabled={setBeatEnabled}
          beatDisplay={beatDisplay}
          onBeatDisplay={setBeatDisplay}
          flashOne={flashOne}
          onFlashOne={setFlashOne}
          metronome={metronome}
          onMetronome={setMetronome}
          musicOff={musicOff}
          onMusicOff={setMusicOff}
          clickVolume={clickVolume}
          onClickVolume={setClickVolume}
          tempo={tempo}
          bpm={doc.bpm}
          beatOffsetMs={doc.beatOffsetMs}
          tempoChanges={doc.tempoChanges}
          grid={grid}
          audioUri={localAudioUri}
          durationMs={playback.endMs}
          timeMs={timeMs}
          playing={playing}
          onSeek={scrubByUser}
          onListen={listenBeat}
          onPause={pbPause}
        />
      ) : null}

      {videoSource ? (
        <PopMenu
          x={videoSource.x}
          y={videoSource.y}
          label="영상 불러오기"
          title="무대와 같이 볼 영상"
          onClose={() => setVideoSource(null)}
          items={[
            { key: "photos", icon: "images-outline", label: "사진 앱에서 고르기", onPress: () => void addVideo("photos") },
            { key: "files", icon: "folder-open-outline", label: "파일에서 고르기", onPress: () => void addVideo("files") },
          ]}
        />
      ) : null}

      {/* 웹 StageMenu.jsx: 빈 무대 오른쪽 버튼 */}
      {stageMenu ? (
        <PopMenu
          x={stageMenu.x}
          y={stageMenu.y}
          label="무대 메뉴"
          onClose={() => setStageMenu(null)}
          items={[
            {
              key: "mark",
              glyph: (
                <Svg width={16} height={16} viewBox="-0.3 -0.3 0.6 0.6">
                  <MarkGlyph shape={markTool.shape} color={markTool.color} strokeWidth={0.07} fit={0.44} />
                </Svg>
              ),
              label: markObject(markTool) ? `여기에 ${markObject(markTool)!.label} 놓기` : "여기에 마킹",
              disabled: (doc.stage.marks?.length ?? 0) >= MARK_MAX,
              onPress: () => {
                const p = snap ? snapPoint(stageMenu.point, doc.stage) : stageMenu.point;
                commit(addMark(doc, p, markTool.shape, markTool.color).doc as Doc);
              },
            },
            { key: "marks", icon: "brush-outline", label: "마킹 · 사물 편집", onPress: startMarking },
            ...(copiedPositions
              ? [{ key: "paste", icon: "clipboard-outline" as const, label: "위치 붙여넣기", onPress: pasteCopied }]
              : []),
            {
              key: "all",
              icon: "checkmark-done-outline",
              label: "모두 선택",
              disabled: doc.dancers.length === 0,
              onPress: () => setSelectedIds(doc.dancers.map((d) => d.id)),
            },
            { key: "stage", icon: "resize-outline", label: "무대 설정", onPress: () => setStageSettingsOpen(true) },
          ]}
        />
      ) : null}

      {countAnchor ? (
        <OptionSheet title="시작 카운트" above={countAnchor} onClose={() => setCountAnchor(null)}>
          {countInEl}
        </OptionSheet>
      ) : null}

      {prompt != null ? (
        <TextPrompt
          visible
          title={
            prompt.kind === "title"
              ? "대형 이름"
              : prompt.kind === "formationName"
                ? "이 대형 이름"
                : prompt.kind === "hold"
                  ? "이 대형 길이 (초)"
                  : prompt.kind === "dancerName"
                    ? "인원 이름"
                    : "인원 추가 (쉼표로 여러 명)"
          }
          initial={
            prompt.kind === "title"
              ? doc.title
              : prompt.kind === "formationName"
                ? doc.formations[prompt.index]?.name ?? ""
                : prompt.kind === "hold"
                  ? String((doc.formations[prompt.index]?.holdMs ?? 0) / 1000)
                  : prompt.kind === "dancerName"
                    ? doc.dancers.find((d) => d.id === prompt.id)?.name ?? ""
                    : ""
          }
          keyboardType={prompt.kind === "hold" ? "decimal-pad" : "default"}
          maxLength={
            prompt.kind === "title"
              ? TITLE_MAX
              : prompt.kind === "hold"
                ? 6
                : prompt.kind === "addDancer"
                  ? 400
                  : NAME_MAX
          }
          onCancel={() => setPrompt(null)}
          onSubmit={submitPrompt}
        />
      ) : null}
    </View>

      {/* 재생 줄 말풍선 · 댄서 메뉴: 위 칸 바깥이라 안을 누를 땐 닫히지 않는다 */}
      {quick ? (
        <QuickPopover
          key={quick.kind}
          state={quick}
          onClose={closeQuick}
          loop={playback.loop}
          onLoopPoint={playback.setLoopPoint}
          onLoopToggle={playback.setLoopOn}
          onLoopClear={playback.clearLoop}
          rate={rate}
          onRate={setRate}
          volume={volume}
          onVolume={setVolume}
        />
      ) : null}
      {/* 음원에서 파형 · 템포를 뽑는 숨은 칸 (일감이 있을 때만 뜬다) */}
      <TrackDecoder />

      {/* 댄서 꾹 누르기 메뉴 (웹 DancerMenu.jsx) */}
      {dancerMenu ? (
        <DancerMenu
          dancers={doc.dancers.filter((d) => dancerMenu.ids.includes(d.id))}
          x={dancerMenu.x}
          y={dancerMenu.y}
          onClose={closeDancerMenu}
          onColor={(color) => menuColor(dancerMenu.ids, color)}
          onRename={menuRename}
          onRemove={() => removeDancersAsk(dancerMenu.ids)}
          onPose3d={editMode ? () => openPose(dancerMenu.ids) : undefined}
        />
      ) : null}
    </View>
  );
}

/** 폰 세로 위 막대에서 제목 칸이 쓸 수 없는 폭: 뒤로 56 · 오른쪽 버튼 142 · 여백 24 */
const BAR_SIDES = 222;

function ToolToggle({
  icon,
  label,
  on,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.toolToggle, on && styles.toolToggleOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Ionicons name={icon} size={14} color={on ? colors.bg : colors.text} />
      <Text style={[styles.toolToggleText, on && styles.toolToggleTextOn]}>{label}</Text>
    </Pressable>
  );
}

function PlayerTile({
  icon,
  label,
  value,
  on,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  on: boolean;
  onPress: (e: GestureResponderEvent) => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.pTile}>
      <View style={[styles.pTileIcon, on && styles.pTileIconOn]}>
        <Ionicons name={icon} size={16} color={on ? colors.bg : colors.text} />
      </View>
      <Text style={styles.pTileLabel} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={styles.pTileVal} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** 폰 가로: 타임라인을 접고 펴는 손잡이 줄 높이 */
const TL_HANDLE_H = 20;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg, padding: 24 },
  muted: { color: colors.textSub, fontSize: 15, textAlign: "center" },

  // fmBar 헤더
  barTitleWrap: { flexDirection: "row", alignItems: "center", gap: 8, maxWidth: 360 },
  barTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  statusPillText: { color: colors.textSub, fontSize: 11, fontWeight: "600" },
  bodyWrap: { flex: 1 },
  bodyWrapWidePlay: { flexDirection: "row" },
  mainCol: { flex: 1, minWidth: 0 },
  // 01-editor-layout.css .fmZoom: 오른쪽 아래 6px · 2px 안쪽 · 30px 버튼 · 숫자 48px (폰 줄 안 줌은 zoomBox)
  stageZoomFloat: {
    position: "absolute",
    right: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  audioDockWide: { borderTopWidth: 0, paddingTop: 2, paddingBottom: 8 },
  // 23-mobile-selection.css .fmSelDock: 아래에 붙은 둥근 칸 (18px) · 위로 번지는 그림자
  selDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -12 },
    elevation: 16,
  },
  // .fmSelDock--strip: 한 줄 띠 (둥근 모서리 · 그림자 없음, 52px 부터 필요한 만큼 위로)
  selDockStrip: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    minHeight: 52,
    justifyContent: "center",
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
  playSidebar: {
    width: 320,
    flexGrow: 0,
    borderLeftWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.bg,
  },
  playSidebarContent: { padding: 16, gap: 12, paddingBottom: 32 },
  sideGroupTitle: { color: colors.textSub, fontSize: 12, fontWeight: "700", marginTop: 6 },
  sideTiles: { flexDirection: "row", gap: 6 },
  sideChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  sideChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  sideChipOn: { backgroundColor: colors.text, borderColor: colors.text },
  sideChipText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  sideRowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  sidePill: { backgroundColor: colors.surface2, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  sidePillLoop: { backgroundColor: colors.loop },
  sidePillText: { color: colors.textSub, fontSize: 11, fontWeight: "700" },
  sideLoopRow: { flexDirection: "row", gap: 6, alignItems: "center" },
  sideLoopBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 2,
  },
  sideMeta: { color: colors.textSub, fontSize: 11 },
  sideLoopVal: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  sideClearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeBtnText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  playBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  playBadgeText: { color: colors.bg, fontSize: 11, fontWeight: "700" },
  barRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  // .fmCmtBtn__dot: 저장하지 못했을 때 (좁은 화면은 저장 글자가 없어 점으로)
  saveDot: { position: "absolute", top: 3, right: 3, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger },
  // 20-memo-mobile.css .fmSaveAlert
  saveAlert: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "rgba(239,68,68,0.12)",
  },
  saveAlertText: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "600" },
  saveAlertBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  saveAlertBtnText: { color: colors.text, fontSize: 12.5, fontWeight: "600" },
  barGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  iconBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },

  // fmTools (11-edit-polish: 옅게 채운 알약, 켜지면 흰 바탕 + 검정 글자)
  toolsScroll: { flexGrow: 0, maxHeight: 46 },
  toolsRow: { paddingHorizontal: 12, paddingVertical: 7, gap: 6, alignItems: "center" },
  // 21-landscape.css .fmTools { padding-top: 4px } (+ 11-edit-polish 아래 2px)
  toolsRowLand: { paddingTop: 4, paddingBottom: 2 },
  toolToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  toolToggleOn: {
    backgroundColor: colors.text,
  },
  toolToggleText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  toolToggleTextOn: { color: colors.bg, fontWeight: "700" },

  // fmStageWrap
  stageWrap: { flex: 1, backgroundColor: colors.bg, position: "relative" },
  // 21-landscape.css .fmStageWrap / .fmPlayer__stage: min-height 150
  stageWrapLandEdit: { minHeight: 150 },
  stageWrapLandPlay: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  // 폰 가로: 위 줄 아래 세로 스크롤 본문 · 타임라인 덮개 · 맨 아래 재생 줄
  landScroll: { flex: 1 },
  landScrollContent: { flexGrow: 1 },
  landTiles: { paddingBottom: 8 },
  tlDock: { position: "absolute", left: 0, right: 0, zIndex: 20, overflow: "hidden" },
  tlHandleRow: { height: TL_HANDLE_H, alignItems: "center", justifyContent: "flex-end" },
  // .fmTlDock__handle: 52×20 · 위만 둥글게 · 옅은 테두리(아래 없음) · 배경 90%
  tlHandle: {
    width: 52,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(236,236,238,0.08)",
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: "rgba(11,11,12,0.9)",
  },
  // .fmTlDock: 옅은 윗선 · 배경 90% (흐림 효과는 없음)
  tlDockBody: { borderTopWidth: 1, borderColor: "rgba(236,236,238,0.08)", backgroundColor: "rgba(11,11,12,0.9)" },
  landDock: { zIndex: 20, backgroundColor: colors.bg },
  landPlayDock: {
    paddingBottom: 4,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.bg,
  },
  stageNameBar: {
    position: "absolute",
    left: 10,
    bottom: 8,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stageNamePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(24,24,26,0.82)",
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "80%",
  },
  stageNameIdx: { color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stageNameTotal: { color: colors.textSub, fontWeight: "500" },
  stageNameText: { color: colors.text, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  playerMemoBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(236,236,238,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  // 24-note-3d.css .fmStageNote
  stageNotePill: {
    position: "absolute",
    top: 12,
    left: 16,
    maxWidth: 420,
    maxHeight: "40%",
    marginRight: 58,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    zIndex: 2,
  },
  stageNoteText: { color: "#fff", fontSize: 14, lineHeight: 20 },

  // fmActions (버튼 모양은 ActionPill)
  actionsDeck: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 6, gap: 6, backgroundColor: colors.bg },
  // 21-landscape.css .fmActions { padding-top: 4px } (모바일 아래 2px)
  actionsDeckLand: { paddingTop: 4, paddingBottom: 2 },
  actionsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  redDot: {
    position: "absolute",
    top: 2,
    right: 3,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  zoomBox: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(236,236,238,0.07)",
    borderRadius: radius.pill,
    paddingHorizontal: 3,
    height: 28,
  },
  zoomBtn: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  // 14-focus.css .fmZoom__btn--on: 글자색 바탕 · 배경색 아이콘
  zoomBtnOn: { backgroundColor: colors.text, borderRadius: radius.pill },
  stageZoomBtn: { width: 30, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  stageZoomValBtn: { height: 30, justifyContent: "center", borderRadius: radius.pill },
  stageZoomVal: {
    minWidth: 48,
    paddingHorizontal: 4,
    color: colors.text,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  zoomBtnText: { color: colors.text, fontSize: 15, fontWeight: "600" },
  zoomVal: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"], minWidth: 36, textAlign: "center" },

  // fmAudioDock (11-edit-polish: 점선 대신 옅게 채운 알약)
  audioDock: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.bg,
    gap: 8,
  },
  // 21-landscape.css .fmAudioDock { padding-bottom: 4px + 안전 영역 }
  audioDockLand: { paddingBottom: 4 },
  audioTime: { flex: 1, textAlign: "right", color: colors.text, fontSize: 12, fontVariant: ["tabular-nums"] },
  audioTimeTotal: { color: colors.textSub },
  audioControls: { flexDirection: "row", alignItems: "center", gap: 6 },
  rewindBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  audioPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  audioRight: { flex: 1, alignItems: "flex-start" },
  trackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: "100%",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  trackBtnOn: { backgroundColor: "rgba(236,236,238,0.11)" },
  trackName: { color: colors.textSub, fontSize: 12, flexShrink: 1 },
  trackChip: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "700",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.25)",
    borderRadius: radius.pill,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },

  // fmPlayer (재생 모드 하단 + OptionTiles)
  playerBottom: { backgroundColor: colors.bg, paddingBottom: 8 },
  playerTransport: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  // 21-landscape.css .fmAudioDock .fmPlayer__transport { padding: 4px 16px }
  playerTransportLand: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  playerTime: { color: colors.text, fontSize: 12, fontVariant: ["tabular-nums"], minWidth: 38 },
  audioNote: { paddingHorizontal: 16, paddingBottom: 6, color: colors.textSub, fontSize: 12, textAlign: "center" },
  playerTimeLand: { fontSize: 13 },
  playerTimeEnd: { color: colors.textSub, textAlign: "right" },
  playerButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  // 07-player.css .fmPlayer__side (폰 가로는 34px)
  sideBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sideBtnLand: { width: 34, height: 34 },
  bigPlayBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  // 21-landscape.css .fmAudioDock .fmPlayer__play: 42px
  bigPlayBtnLand: { width: 42, height: 42, borderRadius: 21 },
  playerTilesGrid: { flexDirection: "row", paddingHorizontal: 12, gap: 6, paddingTop: 4 },
  pTile: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.04)",
  },
  pTileIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(236,236,238,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  pTileIconOn: { backgroundColor: colors.text },
  pTileLabel: { color: colors.text, fontSize: 11, fontWeight: "600" },
  pTileVal: { color: colors.textSub, fontSize: 10 },
});
