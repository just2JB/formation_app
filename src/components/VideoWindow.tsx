import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView } from "expo-video";
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, PanResponder, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import type { StageVideo } from "@/lib/localVideo";
import { colors } from "@/lib/theme";
import type { PlaybackClock } from "@/lib/usePlayback";
import { useVideoFollow } from "@/lib/useVideoFollow";

export type Rect = { left: number; top: number; width: number; height: number };
/** 창을 끌거나 두 손가락으로 벌리는 동안. scale 은 처음 두 손가락 거리와의 비율 */
export type WindowDrag = { dx: number; dy: number; scale: number };

type Props = {
  video: StageVideo;
  rect: Rect;
  /** 떠 있는 창 (아니면 나눠 보기 칸) */
  floating: boolean;
  clock: PlaybackClock;
  rate: number;
  muted: boolean;
  volume: number;
  /** 음악을 따로 틀고 있다: 다른 소리를 끊지 않고 같이 낸다 */
  withMusic: boolean;
  /** 나눠 보기 ↔ 띄워 보기 버튼에 넣을 그림 */
  switchGlyph: ReactNode;
  onSwitch: () => void;
  onSound: () => void;
  onHide: () => void;
  onMenu: (x: number, y: number) => void;
  /** 영상을 열어 알게 된 값 (길이 · 비율) */
  onKnown: (part: Partial<StageVideo>) => void;
  onDrag: (drag: WindowDrag) => void;
  onResize: (dx: number, dy: number) => void;
  onDragEnd: () => void;
};

/** 안드로이드는 그릴 면보다 해독이 먼저 시작되면 (화면을 막 열거나 돌렸을 때) 끝까지 검게 나올 수 있어, 면이 생긴 뒤에 연다 */
const LATE_OPEN = Platform.OS === "android";
/** 버튼을 보여 주는 시간 */
const CONTROLS_MS = 3500;
/** 이만큼 움직이기 전까지는 누르기로 본다 (px) */
const SLOP = 6;

/** 웹 빌드에서 창을 끌 때 글자 선택 · 스크롤을 막는다 */
const WEB_GRAB = Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none", cursor: "grab" } as unknown as ViewStyle) : null;

const spread = (touches: readonly { pageX: number; pageY: number }[]) =>
  touches.length < 2 ? 0 : Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);

/** 무대에 같이 띄우는 영상. 곡 시계만 보고 스스로 따라가므로 재생 프레임마다 다시 그리지 않는다 */
export const VideoWindow = memo(function VideoWindow(props: Props) {
  const { video, rect, floating, clock, rate, muted, volume, withMusic, switchGlyph, onSwitch, onSound, onHide, onMenu, onKnown } = props;
  const player = useVideoPlayer(LATE_OPEN ? null : { uri: video.uri }, (p) => {
    p.loop = false;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    // 문서에는 처음부터 켜져 있다고 하지만 안드로이드는 꺼져 있다: 곡에 맞추려고 속도를 조금 바꿀 때마다 음높이가 흔들린다
    p.preservesPitch = true;
  });
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const viewRef = useRef<ComponentRef<typeof VideoView>>(null);
  const [placed, setPlaced] = useState(!LATE_OPEN);
  const onPlaced = useCallback(() => setPlaced(true), []);
  useEffect(() => {
    if (!LATE_OPEN || !placed) return;
    // 자리를 잡고 한 번 그려져야 영상을 그릴 면이 생긴다
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        player.replaceAsync({ uri: video.uri }).catch(() => {});
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [player, placed, video.uri]);

  // 틀 때 소리 켜기와 겹쳐 다른 앱 소리를 잘못 끊지 않게 섞는 방법을 먼저 정한다
  useEffect(() => {
    player.audioMixingMode = withMusic || muted ? "mixWithOthers" : "auto";
    player.muted = muted;
    player.volume = volume;
  }, [player, muted, volume, withMusic]);

  const known = useRef(onKnown);
  known.current = onKnown;
  useEffect(() => {
    const learn = (sec: number) => {
      if (Number.isFinite(sec) && sec > 0) known.current({ durationMs: Math.round(sec * 1000) });
    };
    const onStatus = (status: string) => {
      if (status === "readyToPlay") {
        setState("ready");
        learn(player.duration);
      } else if (status === "error") setState("error");
    };
    onStatus(player.status);
    const a = player.addListener("statusChange", (e) => onStatus(e.status));
    const b = player.addListener("sourceLoad", (e) => learn(e.duration));
    return () => {
      a.remove();
      b.remove();
    };
  }, [player]);

  /** 실제 화면 비율 (세로로 찍은 영상은 돌려서 보여 준 뒤의 비율) */
  const onFirstFrame = useCallback(() => {
    setState("ready");
    if (Platform.OS === "web") {
      const el = (viewRef.current as unknown as { nativeRef?: { current?: HTMLVideoElement | null } } | null)?.nativeRef?.current;
      if (el?.videoWidth) known.current({ aspect: el.videoWidth / el.videoHeight, durationMs: Math.round(el.duration * 1000) || 0 });
      return;
    }
    // 안드로이드는 넣을 때 재 둔다 (localVideo measureAspect)
    if (Platform.OS !== "ios") return;
    player
      .generateThumbnailsAsync(0, { maxWidth: 160, maxHeight: 160 })
      .then(([shot]) => shot && shot.width > 0 && shot.height > 0 && known.current({ aspect: shot.width / shot.height }))
      .catch(() => {});
  }, [player]);

  const where = useVideoFollow(player, state === "ready", {
    clock,
    rate,
    offsetMs: video.offsetMs,
    durationMs: video.durationMs,
    loud: !muted,
  });

  /* ───────── 버튼 ───────── */
  const [controls, setControls] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showControls = useCallback((on: boolean) => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = on ? setTimeout(() => setControls(false), CONTROLS_MS) : null;
    setControls(on);
  }, []);
  useEffect(() => {
    showControls(true);
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [floating, showControls]);
  const press = (act: () => void) => () => {
    showControls(true);
    act();
  };

  /* ───────── 끌기 ───────── */
  const live = useRef({ ...props, controls, showControls });
  live.current = { ...props, controls, showControls };
  const start = useRef({ moved: false, spread: 0 });
  const [body] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // 버튼 위에서 시작해도 끌면 창이 움직인다
      onMoveShouldSetPanResponderCapture: (_e, g) => live.current.floating && Math.hypot(g.dx, g.dy) > SLOP,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start.current = { moved: false, spread: 0 };
      },
      onPanResponderMove: (e, g) => {
        if (!live.current.floating) return;
        const now = spread(e.nativeEvent.touches);
        if (now > 0 && start.current.spread === 0) start.current.spread = now;
        if (!start.current.moved && now === 0 && Math.hypot(g.dx, g.dy) <= SLOP) return;
        start.current.moved = true;
        live.current.onDrag({ dx: g.dx, dy: g.dy, scale: now > 0 ? now / start.current.spread : 1 });
      },
      onPanResponderRelease: () => {
        if (start.current.moved) live.current.onDragEnd();
        else live.current.showControls(!live.current.controls);
      },
      onPanResponderTerminate: () => start.current.moved && live.current.onDragEnd(),
    }),
  );
  const [corner] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => live.current.showControls(true),
      onPanResponderMove: (_e, g) => live.current.onResize(g.dx, g.dy),
      onPanResponderRelease: () => live.current.onDragEnd(),
      onPanResponderTerminate: () => live.current.onDragEnd(),
    }),
  );

  const note = state === "error" ? "영상을 재생하지 못했어요.\n다른 영상을 골라 주세요." : where === "before" ? "영상 시작 전" : where === "after" ? "영상 끝" : null;

  return (
    <View style={[styles.window, floating && styles.floating, rect, floating && WEB_GRAB]} {...body.panHandlers}>
      <View style={[StyleSheet.absoluteFill, video.mirror && styles.mirror, where !== "in" && styles.dim]} pointerEvents="none">
        <Picture player={player} viewRef={viewRef} onPlaced={onPlaced} onFirstFrame={onFirstFrame} />
      </View>
      {state === "loading" ? <ActivityIndicator style={StyleSheet.absoluteFill} color={colors.text} /> : null}
      {note ? (
        <View style={[StyleSheet.absoluteFill, styles.noteWrap]} pointerEvents="none">
          <Text style={styles.note}>{note}</Text>
        </View>
      ) : null}

      {controls || state === "error" ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <View style={styles.topRow} pointerEvents="box-none">
            <RoundButton label="영상 숨기기" onPress={onHide}>
              <Ionicons name="close" size={16} color={colors.text} />
            </RoundButton>
            <View style={styles.fill} pointerEvents="none" />
            <RoundButton label={floating ? "나눠 보기" : "띄워 보기"} onPress={press(onSwitch)}>
              {switchGlyph}
            </RoundButton>
            <RoundButton label="영상 메뉴" onPress={(x, y) => press(() => onMenu(x, y))()}>
              <Ionicons name="ellipsis-horizontal" size={16} color={colors.text} />
            </RoundButton>
          </View>
          <View style={styles.bottomRow} pointerEvents="box-none">
            <RoundButton label={muted ? "영상 소리 켜기" : "영상 소리 끄기"} onPress={press(onSound)}>
              <Ionicons name={muted ? "volume-mute" : "volume-medium"} size={15} color={colors.text} />
            </RoundButton>
          </View>
        </View>
      ) : null}
      {floating ? (
        <View style={styles.corner} {...corner.panHandlers} accessibilityLabel="영상 크기 조절">
          {controls ? <View style={styles.cornerMark} /> : null}
        </View>
      ) : null}
    </View>
  );
});

/** 창을 끄는 동안에도 영상 자체는 다시 그리지 않는다 */
const Picture = memo(function Picture({
  player,
  viewRef,
  onPlaced,
  onFirstFrame,
}: {
  player: ReturnType<typeof useVideoPlayer>;
  viewRef: React.RefObject<ComponentRef<typeof VideoView> | null>;
  onPlaced: () => void;
  onFirstFrame: () => void;
}) {
  return (
    <VideoView
      ref={viewRef}
      player={player}
      style={styles.picture}
      contentFit="contain"
      nativeControls={false}
      allowsVideoFrameAnalysis={false}
      // 무대 위에 겹치고 모서리를 둥글게 자르려면 안드로이드는 textureView 여야 한다
      surfaceType="textureView"
      playsInline
      onLayout={onPlaced}
      onFirstFrameRender={onFirstFrame}
    />
  );
});

function RoundButton({ label, onPress, children }: { label: string; onPress: (x: number, y: number) => void; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  return (
    <Pressable
      ref={ref}
      style={({ pressed }) => [styles.btn, pressed && styles.btnOn]}
      hitSlop={4}
      onPress={() => ref.current?.measure((_x, _y, w, h, left, top) => onPress(left + w / 2, top + h / 2))}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  window: { position: "absolute", overflow: "hidden", backgroundColor: "#000", zIndex: 6 },
  floating: { borderRadius: 14, boxShadow: "0px 0px 0px 1px rgba(236,236,238,0.16), 0px 12px 32px -10px rgba(0,0,0,0.7)" },
  // 웹의 video 는 네 변을 0 으로 두어도 영상 원래 크기로 나온다 → 크기를 적어 준다
  picture: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  mirror: { transform: [{ scaleX: -1 }] },
  dim: { opacity: 0.35 },
  fill: { flex: 1 },
  noteWrap: { alignItems: "center", justifyContent: "center", padding: 12 },
  note: {
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
    textAlign: "center",
  },
  topRow: { position: "absolute", top: 6, left: 6, right: 6, flexDirection: "row", gap: 6 },
  bottomRow: { position: "absolute", left: 6, bottom: 6, flexDirection: "row", gap: 6 },
  btn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)" },
  btnOn: { backgroundColor: "rgba(60,60,64,0.9)" },
  corner: { position: "absolute", right: 0, bottom: 0, width: 40, height: 40 },
  cornerMark: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 13,
    height: 13,
    borderRightWidth: 3,
    borderBottomWidth: 3,
    borderBottomRightRadius: 7,
    borderColor: "rgba(255,255,255,0.85)",
  },
});
