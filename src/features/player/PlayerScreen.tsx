import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, useLocalSearchParams, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { Reveal } from "@/components/Reveal";
import { TrackDecoder } from "@/components/TrackDecoder";
import { VideoPicture, type VideoPictureRef } from "@/components/VideoPicture";
import { tell } from "@/lib/dialogs";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { useLeave } from "@/lib/hooks/useLeave";
import { PLAYS_AWAY } from "@/lib/media/playAway";
import { useAwake } from "@/lib/media/useAwake";
import { loadPlayer, patchPlayerItem, removePlayerItems, usePlayerItem, type PlayerItem } from "@/lib/storage/playerShelf";
import { colors } from "@/lib/theme";
import { PlayerControls } from "./PlayerControls";
import { BigTime, SeekBar } from "./SeekBar";
import { SoundPlayer } from "./SoundPlayer";
import type { Tool } from "./ToolStrip";
import { useMediaMenu } from "./useMediaMenu";
import { useMediaPlayer } from "./useMediaPlayer";
import { useWave } from "./useWave";

const PLAYER = "/player" as Href;
/** 영상 위에 겹친 버튼을 보여 주는 시간 */
const SHOW_MS = 3500;
const BAR_H = 52;
const PANEL_MAX = 720;

/** 영상 · 음원 하나를 트는 화면 */
export function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = useLeave(PLAYER);
  const item = usePlayerItem(id);
  const missing = useEffectEvent(() => {
    tell("파일을 찾지 못했어요.");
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
  return item ? <Player key={item.id} item={item} leave={leave} /> : null;
}

function Player({ item, leave }: { item: PlayerItem; leave: () => void }) {
  const media = useMediaPlayer(item);
  const { player, onPlaced, ticker, clock, status, playing, durationMs, rate, loop, repeat, toggle, split } = media;
  const wave = useWave(item, status === "ready", durationMs);
  // 음원은 화면이 꺼져도 이어지므로 붙들어 두지 않는다
  useAwake(playing && (item.video || !PLAYS_AWAY));

  const { height } = useWindowDimensions();
  const { land, wide } = useEditorLayout();
  const insets = useBarInsets();
  const [mirror, setMirror] = useState(item.mirror);
  const removed = useRef(false);
  const menu = useMediaMenu({
    onRemove: () => {
      removed.current = true;
      leave();
      // 화면이 닫혀 재생기가 파일을 놓은 뒤에 지운다
      setTimeout(() => void removePlayerItems([item.id]).catch(() => {}), 600);
    },
  });

  /* ───────── 전체 화면: 영상 위에 버튼을 겹치고, 재생 중에는 저절로 숨긴다 ───────── */
  const [full, setFull] = useState(false);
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
    (next: Tool) => {
      if (next === "sync") prepare();
      setTool((now) => (now === next ? null : next));
    },
    [prepare],
  );

  /* ───────── 두고 간 자리와 설정을 남긴다 ───────── */
  const save = useEffectEvent(() => {
    if (removed.current) return;
    void patchPlayerItem(item.id, { atMs: clock.now(), rate, loop, repeat, mirror, durationMs, openedAt: Date.now() }).catch(() => {});
  });
  useEffect(() => {
    if (!playing) save();
  }, [playing]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (now) => {
      if (now !== "active") save();
    });
    return () => {
      sub.remove();
      save();
    };
  }, []);
  // 화면에 없는 동안 앱이 닫혀도 자리를 잃지 않게, 그사이에 가끔 오는 소식마다 남긴다
  useEffect(
    () =>
      ticker.subscribe(() => {
        if (AppState.currentState === "background") save();
      }),
    [ticker],
  );

  const view = useRef<VideoPictureRef>(null);
  const [drawn, setDrawn] = useState(false);
  const onFirstFrame = useCallback(() => {
    setDrawn(true);
    if (Platform.OS !== "web") return;
    const el = (view.current as unknown as { nativeRef?: { current?: HTMLVideoElement | null } } | null)?.nativeRef?.current;
    if (el?.videoWidth) void patchPlayerItem(item.id, { aspect: el.videoWidth / el.videoHeight });
  }, [item.id]);

  const picture = <VideoPicture ref={view} player={player} onPlaced={onPlaced} onFirstFrame={onFirstFrame} />;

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
        low={low}
        tool={tool}
        onTool={onTool}
        video={item.video ? { mirror, onMirror: () => setMirror((on) => !on), full, onFull: land && !full ? null : toggleFull } : null}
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
          {item.video ? (
            <Pressable
              style={styles.video}
              onPress={() => (over ? setShown(!visible) : toggle())}
              disabled={failed}
              accessibilityLabel={over ? (visible ? "버튼 숨기기" : "버튼 보이기") : playing ? "멈춤" : "재생"}
            >
              <View style={[StyleSheet.absoluteFill, mirror && styles.mirror]} pointerEvents="none">
                {picture}
                {/* 영상이 열리기 전까지 목록에서 보던 장면을 그대로 둔다 */}
                {item.thumbUri && !drawn ? <Image source={{ uri: item.thumbUri }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
              </View>
            </Pressable>
          ) : (
            <View style={styles.song}>
              {/* 음원도 같은 재생기를 쓴다. 웹 빌드는 화면에 있어야 소리가 난다 */}
              <View style={styles.hidden}>{picture}</View>
              {failed ? null : (
                <>
                  <BigTime media={media} />
                  <SeekBar media={media} waveHeight={low ? 80 : 168} wave={wave} />
                </>
              )}
            </View>
          )}
          {failed ? (
            <View style={styles.failed}>
              <Text style={styles.failedText} accessibilityRole="alert">
                이 파일은 재생할 수 없어요.
              </Text>
            </View>
          ) : status === "loading" ? (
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

      {item.video && split.needed ? <SoundPlayer source={media.source} onOpen={split.onOpen} /> : null}
      {/* 음원에서 파형을 뽑는 숨은 칸 (일감이 있을 때만 뜬다) */}
      <TrackDecoder />
      {menu.element}
    </View>
  );
}

function TopBar({ name, style, onBack, onMenu }: { name: string; style: object; onBack: () => void; onMenu: (e: GestureResponderEvent) => void }) {
  return (
    <View style={[styles.bar, style]}>
      <Pressable style={({ pressed }) => [styles.icon, pressed && styles.dim]} onPress={onBack} accessibilityRole="button" accessibilityLabel="뒤로">
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
        {name}
      </Text>
      <Pressable style={({ pressed }) => [styles.icon, pressed && styles.dim]} onPress={onMenu} accessibilityRole="button" accessibilityLabel="메뉴">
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
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
  pass: { pointerEvents: "none" },
  mirror: { transform: [{ scaleX: -1 }] },
  failed: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, pointerEvents: "none" },
  failedText: { color: colors.textSub, fontSize: 14, textAlign: "center" },
  shade: { backgroundColor: "rgba(11,11,12,0.62)" },
  panel: { width: "100%", maxWidth: PANEL_MAX, alignSelf: "center", paddingTop: 12 },
  song: { flex: 1, width: "100%", maxWidth: PANEL_MAX, alignSelf: "center", justifyContent: "center", gap: 16, paddingHorizontal: 16 },
});
