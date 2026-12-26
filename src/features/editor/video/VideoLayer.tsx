import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, View, type PanResponderCallbacks, type ViewStyle } from "react-native";
import { PopMenu, type PopMenuItem } from "@/components/PopMenu";
import { confirmRemove, tell } from "@/lib/dialogs";
import { useBoxSize } from "@/lib/hooks/useBoxSize";
import { useEvent } from "@/lib/hooks/useEvent";
import { useLatest } from "@/lib/hooks/useLatest";
import { usePan } from "@/lib/hooks/usePan";
import type { StageVideo } from "@/lib/storage/localVideo";
import { colors } from "@/lib/theme";
import { k, t, type Words } from "@/model/i18n";
import { buttonRoom, dragSplit, floatRect, moveFloat, resizeFloat, splitKey, splitRects, videoSoundOn } from "@/model/stageVideo";
import type { Ticker } from "@/model/ticker";
import type { PlaybackClock } from "../playback/usePlayback";
import { useVideoView, type VideoSide, type VideoView } from "./useVideoView";
import { VideoLayoutGlyph } from "./VideoLayoutGlyph";
import { VideoSyncPanel } from "./VideoSyncPanel";
import { VideoWindow, type Rect, type WindowDrag } from "./VideoWindow";

type Props = {
  /** 보여 줄 영상 (없거나 숨겼으면 null) */
  video: StageVideo | null;
  /** 무대 아래쪽이 다른 것(폰 가로의 타임라인)에 덮인 높이. 영상은 덮이지 않은 곳에만 놓는다 */
  covered: number;
  clock: PlaybackClock;
  /** 재생 위치 (영상 맞추기 창) */
  time: Ticker;
  rate: number;
  volume: number;
  /** 연결한 음원이 있다 */
  hasMusic: boolean;
  /** 음악을 끄고 박 소리만 듣는 중: 영상 소리도 끈다 */
  musicOff: boolean;
  /** 영상 맞추기 창 */
  syncing: boolean;
  onSyncing: (on: boolean) => void;
  onPatch: (part: Partial<StageVideo>) => void;
  /** 다른 영상 고르기 (누른 자리) */
  onReplace: (x: number, y: number) => void;
  /** 영상 소리를 떼어 음원으로 쓰기 (보기 전용이면 null) */
  onTakeSound: (() => void) | null;
  onRemove: () => void;
  /** 무대 */
  children: ReactNode;
};

const SIDES: [VideoSide, Words][] = [
  ["top", k("위에 나눠 보기")],
  ["bottom", k("아래에 나눠 보기")],
  ["left", k("왼쪽에 나눠 보기")],
  ["right", k("오른쪽에 나눠 보기")],
];

type Host = { w: number; h: number };
type PanMove = NonNullable<PanResponderCallbacks["onPanResponderMove"]>;
/** 이보다 낮은 무대에서는 영상 맞추기 창을 한 줄로 줄인다 */
const SHORT_HOST = 320;
/** 덮인 곳을 빼고 남는 높이가 너무 작아지지 않게 */
const MIN_OPEN = 80;

/**
 * 무대 칸에 영상을 같이 놓는다. 떠 있는 창(끌기 · 크기 조절) 또는 나눠 보기(손잡이로 비율 조절).
 * 두 방식 모두 같은 자리의 영상 하나를 옮기기만 하므로 바꿔도 끊기지 않는다.
 */
export function VideoLayer({ video, covered, children, ...rest }: Props) {
  const { size, box } = useBoxSize();
  const host = size.w > 0 ? size : null;
  const [view, setView] = useVideoView();
  const open = useMemo(() => host && { w: host.w, h: Math.max(MIN_OPEN, host.h - covered) }, [covered, host]);
  const parts = useMemo(() => {
    if (!video || !host || !open || view.mode !== "split") return null;
    const split = view[splitKey(open)];
    const cut = splitRects(open, split);
    // 옆으로 나눌 때 무대는 영상이 없을 때처럼 덮인 곳까지 쓴다
    return split.side === "left" || split.side === "right" ? { ...cut, stage: { ...cut.stage, height: host.h } } : cut;
  }, [host, open, video, view]);

  return (
    <View {...box} style={styles.fill}>
      <View style={parts ? [styles.part, parts.stage] : styles.fill}>{children}</View>
      {video && host && open ? <Placed video={video} host={open} short={host.h < SHORT_HOST} view={view} setView={setView} bar={parts?.bar ?? null} spot={parts?.video ?? null} {...rest} /> : null}
    </View>
  );
}

type PlacedProps = Omit<Props, "children" | "video" | "covered"> & {
  video: StageVideo;
  /** 영상을 놓을 수 있는 칸 */
  host: Host;
  short: boolean;
  view: VideoView;
  setView: (next: VideoView, save?: boolean) => void;
  /** 나눠 볼 때 손잡이 · 영상 칸 자리 */
  bar: Rect | null;
  spot: Rect | null;
};

function Placed(props: PlacedProps) {
  const { video, host, view, setView, bar, spot, clock, time, rate, volume, hasMusic, musicOff, syncing, onSyncing, onPatch } = props;
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const liveRef = useLatest(props);

  const floating = spot == null;
  const rect = useMemo(() => spot ?? (floatRect(host, view, video.aspect) as Rect), [host, spot, video.aspect, view]);
  const soundOn = videoSoundOn(video, hasMusic);

  /* ───────── 창 끌기 · 크기: 끌기 시작할 때의 자리에서 다시 셈한다 ───────── */
  const before = useRef<VideoView | null>(null);
  const change = useCallback(
    (next: (from: VideoView, p: PlacedProps) => VideoView) => {
      const p = liveRef.current;
      before.current ??= p.view;
      p.setView(next(before.current, p), false);
    },
    [liveRef],
  );
  const onDrag = useCallback(
    ({ dx, dy, scale }: WindowDrag) =>
      change((from, { host: h, video: v }) => {
        const moved = moveFloat(h, from, v.aspect, dx, dy) as VideoView;
        if (scale === 1) return moved;
        const width = floatRect(h, moved, v.aspect).width * scale;
        return resizeFloat(h, moved, v.aspect, width, { x: 0.5, y: 0.5 }) as VideoView;
      }),
    [change],
  );
  const onResize = useCallback(
    (dx: number, dy: number) =>
      change((from, { host: h, video: v }) => {
        const r = floatRect(h, from, v.aspect);
        // 가로 · 세로 가운데 더 많이 끈 쪽을 따른다
        const width = Math.abs(dx) > Math.abs(dy) * v.aspect ? r.width + dx : r.width + dy * v.aspect;
        return resizeFloat(h, from, v.aspect, width) as VideoView;
      }),
    [change],
  );
  const onDragEnd = useEvent(() => {
    before.current = null;
    setView(view);
  });

  const place = (where: "float" | "split" | VideoSide) => {
    if (where === "float" || where === "split") setView({ ...view, mode: where });
    else {
      const key = splitKey(host);
      setView({ ...view, mode: "split", [key]: { ...view[key], side: where } });
    }
  };
  const onSwitch = useEvent(() => place(spot ? "float" : "split"));
  const onSound = useEvent(() => {
    if (musicOff) tell(t("메트로놈만 듣는 중이에요"), t("박자 설정에서 '메트로놈만'을 꺼 주세요."));
    else onPatch({ sound: !videoSoundOn(video, hasMusic) });
  });
  const onHide = useEvent(() => onPatch({ hidden: true }));
  const onMenu = useCallback((x: number, y: number) => setMenu({ x, y }), []);
  // 이미 아는 값이면 다시 저장하지 않는다
  const onKnown = useEvent((part: Partial<StageVideo>) => {
    const differs = (Object.keys(part) as (keyof StageVideo)[]).some((k) =>
      k === "aspect" ? Math.abs((part.aspect ?? 0) - video.aspect) > 0.02 : part[k] !== video[k],
    );
    if (differs) onPatch(part);
  });

  const side = view[splitKey(host)].side;
  const switchGlyph = useMemo(() => <VideoLayoutGlyph place={floating ? side : "float"} />, [floating, side]);

  const menuItems = (): PopMenuItem[] => [
    { key: "sync", icon: "timer-outline", label: t("영상 맞추기"), onPress: () => onSyncing(true) },
    // 창이 좁아 버튼으로 두지 못한 것
    ...(buttonRoom(rect.width) < 2
      ? [
          {
            key: "loud",
            icon: soundOn ? ("volume-mute-outline" as const) : ("volume-medium-outline" as const),
            label: soundOn ? t("영상 소리 끄기") : t("영상 소리 켜기"),
            onPress: onSound,
          },
          { key: "hide", icon: "eye-off-outline" as const, label: t("영상 숨기기"), onPress: onHide },
        ]
      : []),
    { key: "float", glyph: <VideoLayoutGlyph place="float" />, label: t("띄워 보기"), checked: floating, onPress: () => place("float") },
    ...SIDES.map(([key, label]) => ({
      key,
      glyph: <VideoLayoutGlyph place={key} />,
      label: t(label),
      checked: !floating && side === key,
      onPress: () => place(key),
    })),
    {
      key: "mirror",
      icon: "swap-horizontal-outline",
      label: t("영상 좌우 반전"),
      checked: video.mirror,
      onPress: () => onPatch({ mirror: !video.mirror }),
    },
    ...(props.onTakeSound
      ? [{ key: "sound", icon: "musical-notes-outline" as const, label: t("영상 소리를 음원으로"), onPress: props.onTakeSound }]
      : []),
    { key: "replace", icon: "film-outline", label: t("다른 영상 고르기"), onPress: () => menu && props.onReplace(menu.x, menu.y) },
    {
      key: "remove",
      icon: "trash-outline",
      label: t("영상 빼기"),
      danger: true,
      onPress: () => confirmRemove(t("영상을 뺄까요?"), t("사진 앱에 있는 원본은 그대로 있어요."), t("빼기"), props.onRemove),
    },
  ];

  return (
    <>
      <VideoWindow
        // 다른 영상이면 재생기를 새로 만든다
        key={video.uri}
        video={video}
        rect={rect}
        floating={floating}
        clock={clock}
        rate={rate}
        muted={!soundOn || musicOff}
        volume={volume}
        withMusic={hasMusic}
        switchGlyph={switchGlyph}
        onSwitch={onSwitch}
        onSound={onSound}
        onHide={onHide}
        onMenu={onMenu}
        onKnown={onKnown}
        onDrag={onDrag}
        onResize={onResize}
        onDragEnd={onDragEnd}
      />
      {bar ? <SplitBar host={host} view={view} bar={bar} setView={setView} /> : null}
      {syncing ? (
        <VideoSyncPanel
          video={video}
          time={time}
          short={props.short}
          onOffset={(offsetMs) => onPatch({ offsetMs })}
          onClose={() => onSyncing(false)}
        />
      ) : null}
      {menu ? <PopMenu x={menu.x} y={menu.y} label={t("영상 메뉴")} title={video.name} items={menuItems()} onClose={() => setMenu(null)} /> : null}
    </>
  );
}

/** 나눠 보기 손잡이. 끄는 동안은 손잡이만 움직이고, 놓으면 두 칸 크기를 바꾼다 (무대를 프레임마다 다시 그리지 않게) */
function SplitBar({ host, view, bar, setView }: { host: Host; view: VideoView; bar: Rect; setView: PlacedProps["setView"] }) {
  const key = splitKey(host);
  const split = view[key];
  const across = split.side === "left" || split.side === "right";
  const [ratio, setRatio] = useState<number | null>(null);
  const save = (next: number) => setView({ ...view, [key]: { ...split, ratio: next } });
  const drag: PanMove = (_e, g) => setRatio(dragSplit(host, split, g.dx, g.dy));
  const drop: PanMove = (_e, g) => {
    save(dragSplit(host, split, g.dx, g.dy));
    setRatio(null);
  };
  const pan = usePan({ onPanResponderGrant: drag, onPanResponderMove: drag, onPanResponderRelease: drop, onPanResponderTerminate: drop });
  const shown = ratio == null ? bar : splitRects(host, { ...split, ratio }).bar;
  const nudge = (by: number) => save(Math.min(0.8, Math.max(0.2, split.ratio + by)));
  return (
    <View
      style={[styles.bar, shown, ratio != null && styles.barOn, across ? WEB_COL : WEB_ROW]}
      hitSlop={across ? { left: 8, right: 8 } : { top: 8, bottom: 8 }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("영상과 무대 비율")}
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={Math.round((ratio ?? split.ratio) * 100)}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? 0.05 : -0.05)}
      {...pan}
    >
      <View style={[styles.grip, across ? styles.gripTall : styles.gripWide]} pointerEvents="none" />
    </View>
  );
}

const web = (cursor: string) => (Platform.OS === "web" ? ({ touchAction: "none", cursor } as unknown as ViewStyle) : null);
const WEB_COL = web("col-resize");
const WEB_ROW = web("row-resize");

const styles = StyleSheet.create({
  fill: { flex: 1 },
  part: { position: "absolute", overflow: "hidden" },
  bar: { position: "absolute", zIndex: 7, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  barOn: { backgroundColor: "rgba(236,236,238,0.24)" },
  grip: { borderRadius: 2, backgroundColor: "rgba(236,236,238,0.45)" },
  gripWide: { width: 44, height: 4 },
  gripTall: { width: 4, height: 44 },
});
