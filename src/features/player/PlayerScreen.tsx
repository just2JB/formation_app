import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, useLocalSearchParams, useNavigation, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { Reveal } from "@/components/Reveal";
import { TrackDecoder } from "@/components/TrackDecoder";
import { VideoPicture, type VideoPictureRef } from "@/components/VideoPicture";
import { tell } from "@/lib/dialogs";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useEvent } from "@/lib/hooks/useEvent";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { useLeave } from "@/lib/hooks/useLeave";
import { useSlow } from "@/lib/hooks/useSlow";
import { PLAYS_AWAY } from "@/lib/media/playAway";
import { useAwake } from "@/lib/media/useAwake";
import { HIDDEN_PX } from "@/lib/media/useVideoFile";
import { loadPlayer, patchPlayerItem, removePlayerItems, usePlayerItem, type PlayerItem } from "@/lib/storage/playerShelf";
import { SETTINGS, savedSetting, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { REPEAT, besideInQueue, nextRepeat } from "@/model/playerQueue";
import { PlayerControls } from "./PlayerControls";
import { BigTime, SeekBar } from "./SeekBar";
import { SoundPlayer } from "./SoundPlayer";
import type { Tool } from "./ToolStrip";
import { useMediaMenu } from "./useMediaMenu";
import { useMediaPlayer } from "./useMediaPlayer";
import { useQueue, type Queue } from "./useQueue";
import { useWave } from "./useWave";

const PLAYER = "/player" as Href;
/** 영상 위에 겹친 버튼을 보여 주는 시간 */
const SHOW_MS = 3500;
/** 금방 열리면 여는 중이라고 보이지 않는다 */
const SLOW_MS = 300;
/** 그림이 나왔다는 소식이 없어도 이만큼 지나면 덮어 둔 장면을 걷는다 */
const COVER_MS = 1000;
/** 이만큼 튼 뒤에 누른 이전은 이 파일의 처음으로 간다 */
const RESTART_MS = 3000;
const BAR_H = 52;
const PANEL_MAX = 720;

/** 영상 · 음원을 트는 화면. id: 연 파일 · now: 거기서 이어서 넘어간 파일 */
export function PlayerScreen() {
  const { id, now } = useLocalSearchParams<{ id: string; now?: string }>();
  // 이 화면의 주소만 고친다: 다른 화면이 위에 떠 있을 때도 넘어간다
  const navigation = useNavigation<{ setParams: (params: { now: string }) => void }>();
  const leave = useLeave(PLAYER);
  const item = usePlayerItem(now ?? id);
  const queue = useQueue(id, now ?? id);
  const go = useCallback((next: string) => navigation.setParams({ now: next }), [navigation]);
  const missing = useEffectEvent(() => {
    tell(t("파일을 찾지 못했어요."));
    leave();
  });
  useEffect(() => {
    let alive = true;
    void loadPlayer().then((items) => {
      if (alive && !items.some((one) => one.id === id)) missing();
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return item ? <Player item={item} opened={now == null} queue={queue} onGo={go} leave={leave} /> : null;
}

type Props = {
  item: PlayerItem;
  /** 목록이나 다른 앱에서 연 파일인지. 아니면 앞 파일에 이어서 튼다 */
  opened: boolean;
  queue: Queue;
  /** 다른 파일로 넘어간다 */
  onGo: (id: string) => void;
  leave: () => void;
};

/** 파일이 바뀌어도 이 화면과 재생기는 그대로 둔다 (useMediaPlayer) */
function Player({ item, opened, queue, onGo, leave }: Props) {
  const { id } = item;
  const next = besideInQueue(queue.ids, id, 1);
  const prev = besideInQueue(queue.ids, id, -1);
  const [repeat, setRepeat] = useSavedSetting(SETTINGS.playerRepeat);
  const all = repeat === REPEAT.all;
  const media = useMediaPlayer(item, {
    opened,
    again: repeat === REPEAT.one || (all && next == null),
    onEnd: () => {
      if (!all || next == null) return false;
      onGo(next);
      return true;
    },
  });
  const { player, onPlaced, ticker, status, playing, durationMs, toggle, seek, split, keep } = media;
  const slow = useSlow(status === "loading", SLOW_MS);
  const wave = useWave(item, status === "ready", durationMs);
  // 음원은 화면이 꺼져도 이어지므로 붙들어 두지 않는다
  useAwake(playing && (item.video || !PLAYS_AWAY));

  const { height } = useWindowDimensions();
  const { land, wide } = useEditorLayout();
  const insets = useBarInsets();
  const { mirror } = item;
  const removed = useRef(false);
  const menu = useMediaMenu({
    onRemove: () => {
      removed.current = true;
      leave();
      // 화면이 닫혀 재생기가 파일을 놓은 뒤에 지운다
      setTimeout(() => void removePlayerItems([id]).catch(() => {}), 600);
    },
  });

  /* ───────── 전체 화면: 영상 위에 버튼을 겹치고, 재생 중에는 저절로 숨긴다 ───────── */
  const [wantsFull, setFull] = useState(false);
  const full = wantsFull && item.video;
  const over = item.video && (full || land);
  const low = height <= 500;
  const [shown, setShown] = useState(true);
  /** 버튼을 만질 때마다 숨길 때를 다시 센다 */
  const [touched, setTouched] = useState(0);
  const hides = over && shown && playing && !menu.shown;
  useEffect(() => {
    if (!hides) return undefined;
    const timer = setTimeout(() => setShown(false), SHOW_MS);
    return () => clearTimeout(timer);
  }, [hides, touched]);
  // 숨긴 채로 멈추거나 끝나면 다시 보인다
  const [was, setWas] = useState(playing);
  if (was !== playing) {
    setWas(playing);
    if (!playing) setShown(true);
  }
  const visible = shown || !over;

  const toggleFull = useCallback(() => {
    setShown(true);
    setFull((on) => !on);
  }, []);
  useEffect(() => {
    if (!full) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setFull(false);
      return true;
    });
    return () => sub.remove();
  }, [full]);
  // 폰은 화면 회전을 잠가 두었어도 영상 모양에 맞춰 돌린다. 이미 가로로 들고 있으면 바꿀 것이 없다
  const turn = full && !wide ? ((item.aspect ?? 1) > 1 ? "landscape" : "portrait") : "default";

  const onTouch = () => {
    setTouched((n) => n + 1);
    return false;
  };
  /** 펼쳐 둔 배속 · 구간 반복 · 소리 싱크 */
  const [tool, setTool] = useState<Tool | null>(null);
  const { prepare } = split;
  const onTool = useCallback(
    (one: Tool) => {
      if (one === "sync") prepare();
      setTool((now) => (now === one ? null : one));
    },
    [prepare],
  );

  /* ───────── 두고 간 자리와 설정을 남긴다 ───────── */
  const save = useCallback(() => {
    if (removed.current) return;
    // 이어서 튼 파일은 연 것으로 치지 않는다: 최근에 연 순서로 놓인 목록이 뒤섞인다
    void patchPlayerItem(id, { ...keep(), ...(opened && { openedAt: Date.now() }) }).catch(() => {});
  }, [id, keep, opened]);
  // 다른 파일로 넘어가거나 화면을 나갈 때
  useEffect(() => save, [save]);
  useEffect(() => {
    if (!playing) save();
  }, [playing, save]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (now) => {
      if (now !== "active") save();
    });
    return () => sub.remove();
  }, [save]);
  // 화면에 없는 동안 앱이 닫혀도 자리를 잃지 않게, 그사이에 가끔 오는 소식마다 남긴다
  useEffect(
    () =>
      ticker.subscribe(() => {
        if (AppState.currentState === "background") save();
      }),
    [save, ticker],
  );

  /* ───────── 폴더 전체 반복: 열 수 없는 파일은 건너뛴다 ───────── */
  const broken = useRef(new Set<string>());
  const passBroken = useEffectEvent(() => {
    broken.current.add(id);
    // 모두 열 수 없으면 그만둔다
    if (!opened && all && next != null && broken.current.size < queue.ids.length) onGo(next);
  });
  useEffect(() => {
    if (status === "ready") broken.current.clear();
    if (status === "error") passBroken();
  }, [status]);

  /* ───────── 그림 ───────── */
  const view = useRef<VideoPictureRef>(null);
  /** 그림이 나온 파일 */
  const [drawn, setDrawn] = useState<string | null>(null);
  const settled = useSlow(status === "ready", COVER_MS);
  const covered = item.thumbUri != null && drawn !== id && !settled;
  const onFirstFrame = useEvent(() => {
    setDrawn(id);
    if (Platform.OS !== "web") return;
    const el = (view.current as unknown as { nativeRef?: { current?: HTMLVideoElement | null } } | null)?.nativeRef?.current;
    if (el?.videoWidth) void patchPlayerItem(id, { aspect: el.videoWidth / el.videoHeight });
  });

  const failed = status === "error";
  const side = { paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right };
  const bar = (
    <TopBar
      name={item.name}
      style={{ paddingTop: insets.top, paddingLeft: 4 + insets.left, paddingRight: 4 + insets.right }}
      onBack={full ? toggleFull : leave}
      onMenu={(e) => menu.open(item, e.nativeEvent.pageX, e.nativeEvent.pageY)}
    />
  );
  const controls = (
    <View style={[styles.panel, side, { paddingBottom: (low ? 4 : 12) + insets.bottom }]}>
      <PlayerControls
        media={media}
        dim={slow || failed}
        low={low}
        tool={tool}
        onTool={onTool}
        repeat={{ mode: repeat, inFolder: queue.inFolder }}
        // 화면을 다시 그리기 전에 또 눌러도 한 칸씩 넘어간다
        onRepeat={() => setRepeat(nextRepeat(savedSetting(SETTINGS.playerRepeat)))}
        beside={
          prev != null && next != null
            ? { onPrev: () => (ticker.get() > RESTART_MS ? seek(0) : onGo(prev)), onNext: () => onGo(next) }
            : null
        }
        video={
          item.video
            ? { mirror, onMirror: () => void patchPlayerItem(id, { mirror: !mirror }), full, onFull: land && !full ? null : toggleFull }
            : null
        }
      />
    </View>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ orientation: turn, autoHideHomeIndicator: over && !visible }} />
      <StatusBar style="light" hidden={(over && !visible) || land} />
      <View style={styles.fill} onStartShouldSetResponderCapture={onTouch}>
        {over ? null : bar}
        <View style={styles.fill}>
          {/* 음원도 같은 재생기를 쓴다. 웹 빌드는 화면에 있어야 소리가 나고, 다음 파일이 영상이면 여기에 그대로 나온다 */}
          <Pressable
            style={item.video ? styles.video : styles.hidden}
            onPress={() => (over ? setShown(!visible) : toggle())}
            disabled={failed || !item.video}
            accessible={item.video}
            accessibilityLabel={over ? (visible ? t("버튼 숨기기") : t("버튼 보이기")) : playing ? t("멈춤") : t("재생")}
          >
            <View style={[StyleSheet.absoluteFill, mirror && styles.mirror]} pointerEvents="none">
              <VideoPicture ref={view} player={player} onPlaced={onPlaced} onFirstFrame={onFirstFrame} />
              {/* 영상이 열리기 전까지 목록에서 보던 장면을 그대로 둔다 */}
              {covered ? <Image source={{ uri: item.thumbUri! }} style={StyleSheet.absoluteFill} resizeMode="contain" fadeDuration={0} /> : null}
            </View>
          </Pressable>
          {item.video || failed ? null : (
            <View style={styles.song}>
              <BigTime media={media} />
              <SeekBar media={media} waveHeight={low ? 80 : 168} wave={wave} />
            </View>
          )}
          {failed ? (
            <View style={styles.failed}>
              <Text style={styles.failedText} accessibilityRole="alert">
                {t("이 파일은 재생할 수 없어요.")}
              </Text>
            </View>
          ) : slow ? (
            <ActivityIndicator style={[StyleSheet.absoluteFill, styles.pass]} color={colors.text} />
          ) : null}
        </View>
        {over ? null : controls}
        {over && visible ? (
          <Reveal from={0} ms={160} style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View style={styles.shade}>{bar}</View>
            <View style={styles.fill} pointerEvents="none" />
            <View style={[styles.shade, low ? { paddingTop: 4 } : { paddingTop: 12 }]}>{controls}</View>
          </Reveal>
        ) : null}
      </View>

      {split.needed ? <SoundPlayer source={media.source} onOpen={split.onOpen} /> : null}
      {/* 음원에서 파형을 뽑는 숨은 칸 (일감이 있을 때만 뜬다) */}
      <TrackDecoder />
      {menu.element}
    </View>
  );
}

function TopBar({ name, style, onBack, onMenu }: { name: string; style: object; onBack: () => void; onMenu: (e: GestureResponderEvent) => void }) {
  return (
    <View style={[styles.bar, style]}>
      <Pressable style={({ pressed }) => [styles.icon, pressed && styles.dim]} onPress={onBack} accessibilityRole="button" accessibilityLabel={t("뒤로")}>
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
        {name}
      </Text>
      <Pressable style={({ pressed }) => [styles.icon, pressed && styles.dim]} onPress={onMenu} accessibilityRole="button" accessibilityLabel={t("메뉴")}>
        <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1, minHeight: 0 },
  dim: { opacity: 0.6 },
  bar: { flexDirection: "row", alignItems: "center" },
  icon: { width: 48, height: BAR_H, alignItems: "center", justifyContent: "center" },
  name: { flex: 1, minWidth: 0, color: colors.text, fontSize: 16, fontWeight: "600", textAlign: "center" },
  video: { ...StyleSheet.absoluteFill, backgroundColor: "#000" },
  hidden: { position: "absolute", width: HIDDEN_PX, height: HIDDEN_PX, opacity: 0 },
  pass: { pointerEvents: "none" },
  mirror: { transform: [{ scaleX: -1 }] },
  failed: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, pointerEvents: "none" },
  failedText: { color: colors.textSub, fontSize: 14, textAlign: "center" },
  shade: { backgroundColor: "rgba(11,11,12,0.62)" },
  panel: { width: "100%", maxWidth: PANEL_MAX, alignSelf: "center", paddingTop: 12 },
  song: { flex: 1, width: "100%", maxWidth: PANEL_MAX, alignSelf: "center", justifyContent: "center", gap: 16, paddingHorizontal: 16 },
});
