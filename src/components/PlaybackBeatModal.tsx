import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "@/lib/theme";
import type { LoopRange } from "@/lib/usePlayback";
import type { TempoActions, TempoChange } from "@/lib/useTempoEditor";
import {
  RATE_PRESETS,
  clampRate,
  formatRate,
  formatTime,
  gridSectionAt,
} from "@/model/formationModel";
import { BeatPanel } from "./BeatPanel";
import type { TempoGrid } from "./BeatWave";
import { CountInSettings } from "./CountInSettings";
import { Slider } from "./Slider";
import { MODAL_PROPS } from "@/lib/dialogs";
import { landSheetSize, useEditorLayout } from "@/lib/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/useKeyboardInset";
import { BEAT_DISPLAYS, SETTINGS } from "@/lib/useSavedSetting";

export type PlaybackTab = "playback" | "beat";

type Props = {
  visible: boolean;
  initialTab: PlaybackTab;
  onClose: () => void;
  // 재생 옵션
  rate: number;
  onRate: (next: number) => void;
  loop: LoopRange;
  onLoopPoint: (which: "start" | "end") => void;
  onLoopToggle: (on: boolean) => void;
  onLoopClear: () => void;
  countdownSec: number;
  onCountdownSec: (opt: number) => void;
  countInBeats: boolean;
  onCountInBeats: (on: boolean) => void;
  // 로컬 음원
  audioName: string | null;
  onPickAudio: () => void;
  onRemoveAudio: () => void;
  onShareAudio: () => void;
  /** 붙여 둔 영상의 소리를 음원으로 (영상이 없거나 이미 음원이 있으면 null) */
  onVideoSound: (() => void) | null;
  /** 영상에서 음원을 떼는 중 */
  audioBusy: boolean;
  /** 연결된 음원 파일을 열지 못했다 */
  audioFailed: boolean;
  // 박자 / 템포 구간
  beatEnabled: boolean;
  onBeatEnabled: (on: boolean) => void;
  /** BEAT_DISPLAYS 에서 몇 번째인지 */
  beatDisplay: number;
  onBeatDisplay: (index: number) => void;
  flashOne: boolean;
  onFlashOne: (on: boolean) => void;
  metronome: boolean;
  onMetronome: (on: boolean) => void;
  musicOff: boolean;
  onMusicOff: (on: boolean) => void;
  clickVolume: number;
  onClickVolume: (next: number) => void;
  tempo: { actions: TempoActions; analyzing: boolean; message: string };
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: TempoChange[];
  grid: TempoGrid | null;
  audioUri: string | null;
  durationMs: number;
  timeMs: number;
  playing: boolean;
  onSeek: (ms: number) => void;
  onListen: () => void;
  onPause: () => void;
};

/**
 * 웹 PlaybackSettings.jsx + BeatModal.jsx + AudioBar(로컬) 통합 이식:
 * - 탭 1: 재생 옵션 (배속 · 구간 반복 · 재생 전 카운트 · 로컬 음원)
 * - 탭 2: 박자 카운트 (BeatPanel: BPM 자동 · 수동 찾기, 템포 구간, 파형에서 1박 맞추기 · 표시 · 박 소리)
 */
export function PlaybackBeatModal({
  visible,
  initialTab,
  onClose,
  rate,
  onRate,
  loop,
  onLoopPoint,
  onLoopToggle,
  onLoopClear,
  countdownSec,
  onCountdownSec,
  countInBeats,
  onCountInBeats,
  audioName,
  onPickAudio,
  onRemoveAudio,
  onShareAudio,
  onVideoSound,
  audioBusy,
  audioFailed,
  beatEnabled,
  onBeatEnabled,
  beatDisplay,
  onBeatDisplay,
  flashOne,
  onFlashOne,
  metronome,
  onMetronome,
  musicOff,
  onMusicOff,
  clickVolume,
  onClickVolume,
  tempo,
  bpm,
  beatOffsetMs,
  tempoChanges,
  grid,
  audioUri,
  durationMs,
  timeMs,
  playing,
  onSeek,
  onListen,
  onPause,
}: Props) {
  // 폰 가로(21-landscape.css .fmOptSheet)는 폭이 넓어도 아래 창 · 가운데 좁게 · 손잡이 없음
  const { width, height, wide, land } = useEditorLayout();
  // 창은 그대로 두고 본문만 키보드 위까지로 줄인 뒤, BPM 칸이 가려졌으면 보이게 올린다
  const keyboard = useKeyboardInset();
  const popBottom = POP_BOTTOM + useBarInsets().bottom;
  const covered = wide ? Math.max(0, keyboard - popBottom) : keyboard;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const bodyRef = useRef<ComponentRef<typeof View>>(null);
  const bpmRef = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (keyboard <= 0 || !bpmRef.current?.isFocused()) return undefined;
    // 줄어든 배치가 화면에 반영된 뒤에 잰다
    const t = setTimeout(() => {
      const input = bpmRef.current;
      const body = bodyRef.current;
      if (!input || !body) return;
      // 줄어든 본문의 아래 끝과 견준다 (창 높이는 안드로이드에서 시스템 막대를 뺀 값이라 쓰지 않는다)
      viewRef.current?.measureInWindow((_vx, viewTop, _vw, viewH) =>
        input.measureInWindow((_x, top, _w, h) => {
          if (top + h <= viewTop + viewH - 8) return;
          input.measureLayout(body, (_l, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }));
        }),
      );
    }, 50);
    return () => clearTimeout(t);
  }, [keyboard]);
  const [tab, setTab] = useState(initialTab);
  // 파형 · 구간 막대를 옆으로 끄는 동안엔 본문이 따라 움직이지 않게
  const [scrollLocked, setScrollLocked] = useState(false);

  const bpmNow = grid ? grid[gridSectionAt(timeMs, grid)].bpm : bpm;
  const canBeatCount = Boolean(beatEnabled && bpm);
  const sound: SoundMode = musicOff ? "only" : metronome ? "on" : "off";
  const loopReady = loop.start != null && loop.end != null && loop.end > loop.start + 100;

  return (
    <Modal visible={visible} transparent animationType={wide ? "fade" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <View style={wide ? [styles.popBackdrop, { paddingBottom: popBottom }] : styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            wide ? [styles.popPanel, { height: Math.min(580, height - 150) }] : [styles.sheetPanel, land && landSheetSize(width, height)],
            covered > 0 && { paddingBottom: covered },
          ]}
        >
          <SafeAreaView style={styles.screen} edges={wide ? [] : ["bottom"]}>
            {!wide && !land ? <View style={styles.sheetHandle} /> : null}
            <View style={styles.header}>
          <Text style={styles.title}>재생 · 박자</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.close}>닫기</Text>
          </Pressable>
        </View>

        <View style={styles.tabs}>
          <Pressable style={[styles.tab, tab === "playback" && styles.tabOn]} onPress={() => setTab("playback")}>
            <Text style={[styles.tabText, tab === "playback" && { color: colors.bg }]}>재생 · 음원</Text>
          </Pressable>
          <Pressable style={[styles.tab, tab === "beat" && styles.tabOn]} onPress={() => setTab("beat")}>
            <Text style={[styles.tabText, tab === "beat" && { color: colors.bg }]}>
              박자 카운트{bpmNow ? ` (${bpmNow})` : ""}
            </Text>
          </Pressable>
        </View>

        <View ref={viewRef} collapsable={false} style={styles.scrollBox}>
        <ScrollView ref={scrollRef} scrollEnabled={!scrollLocked} keyboardShouldPersistTaps="handled">
          <View ref={bodyRef} collapsable={false} style={styles.body}>
          {tab === "playback" ? (
            <>
              {/* 배속 */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>배속</Text>
                  <Text style={styles.accentVal}>{formatRate(rate)}</Text>
                </View>
                <View style={styles.rowGap}>
                  <Pressable style={styles.btn} onPress={() => onRate(clampRate(rate - 0.05))}>
                    <Text style={styles.btnText}>−0.05x</Text>
                  </Pressable>
                  <Pressable style={styles.btn} onPress={() => onRate(1)}>
                    <Text style={styles.btnText}>1x</Text>
                  </Pressable>
                  <Pressable style={styles.btn} onPress={() => onRate(clampRate(rate + 0.05))}>
                    <Text style={styles.btnText}>+0.05x</Text>
                  </Pressable>
                </View>
                <View style={styles.rowGap}>
                  {RATE_PRESETS.map((v: number) => {
                    const on = Math.abs(rate - v) < 0.005;
                    return (
                      <Pressable key={v} style={[styles.chip, on && styles.chipOn]} onPress={() => onRate(v)}>
                        <Text style={[styles.chipText, on && { color: colors.bg }]}>{formatRate(v)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 구간 반복 */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>구간 반복</Text>
                  <Pressable
                    style={[styles.togglePill, loop.on && loopReady && styles.togglePillOn, !loopReady && { opacity: 0.4 }]}
                    disabled={!loopReady}
                    onPress={() => onLoopToggle(!loop.on)}
                  >
                    <Text style={[styles.toggleText, loop.on && loopReady && { color: colors.bg }]}>
                      {loop.on && loopReady ? "켜짐" : "꺼짐"}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.rowGap}>
                  <Pressable style={styles.loopBtn} onPress={() => onLoopPoint("start")}>
                    <Text style={styles.meta}>시작</Text>
                    <Text style={styles.loopVal}>{loop.start != null ? formatTime(loop.start) : "—"}</Text>
                  </Pressable>
                  <Pressable style={styles.loopBtn} onPress={() => onLoopPoint("end")}>
                    <Text style={styles.meta}>끝</Text>
                    <Text style={styles.loopVal}>{loop.end != null ? formatTime(loop.end) : "—"}</Text>
                  </Pressable>
                  {loop.start != null || loop.end != null ? (
                    <Pressable style={styles.btn} onPress={onLoopClear}>
                      <Text style={[styles.btnText, { color: colors.danger }]}>지우기</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.hint}>원하는 위치에 두고 시작 · 끝을 누르면 지금 위치({formatTime(timeMs)})로 찍혀요.</Text>
              </View>

              <CountInSettings
                countdownSec={countdownSec}
                onCountdownSec={onCountdownSec}
                countInBeats={countInBeats}
                onCountInBeats={onCountInBeats}
                canBeatCount={canBeatCount}
              />

              {/* 로컬 음원 */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>음원 (기기 파일)</Text>
                  {audioName ? (
                    <Pressable onPress={onRemoveAudio}>
                      <Text style={[styles.link, { color: colors.danger }]}>연결 해제</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.meta} numberOfLines={audioName ? 1 : 2}>
                  {audioBusy ? "영상에서 음원을 떼는 중이에요…" : (audioName ?? "연결된 음원이 없어요. 영상을 고르면 소리만 떼어 써요.")}
                </Text>
                {audioFailed ? <Text style={styles.failed}>음원을 불러오지 못했어요. 파일을 다시 골라 주세요.</Text> : null}
                <View style={styles.rowGap}>
                  <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={onPickAudio}>
                    <Text style={styles.primaryBtnText}>{audioName ? "다른 음원 고르기" : "음원 · 영상 불러오기"}</Text>
                  </Pressable>
                  {onVideoSound ? (
                    <Pressable style={[styles.btn, { justifyContent: "center" }]} onPress={onVideoSound}>
                      <Text style={styles.btnText}>영상 소리 쓰기</Text>
                    </Pressable>
                  ) : null}
                  {audioName && !audioFailed ? (
                    <Pressable style={[styles.btn, { justifyContent: "center" }]} onPress={onShareAudio}>
                      <Text style={styles.btnText}>음원 받기</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>박자 카운트 표시</Text>
                <Pressable
                  style={[styles.togglePill, beatEnabled && styles.togglePillOn]}
                  onPress={() => onBeatEnabled(!beatEnabled)}
                >
                  <Text style={[styles.toggleText, beatEnabled && { color: colors.bg }]}>{beatEnabled ? "켜짐" : "꺼짐"}</Text>
                </Pressable>
              </View>
              {/* 웹 .fmBeatModal__body--off: 꺼져 있으면 흐리게 · 누를 수 없게 */}
              <View style={[styles.beatBody, !beatEnabled && styles.beatBodyOff]}>
                <BeatPanel
                  tempo={tempo}
                  bpm={bpm}
                  beatOffsetMs={beatOffsetMs}
                  tempoChanges={tempoChanges}
                  grid={grid}
                  audioUri={audioUri}
                  durationMs={durationMs}
                  timeMs={timeMs}
                  playing={playing}
                  onSeek={onSeek}
                  onListen={onListen}
                  onPause={onPause}
                  onLock={setScrollLocked}
                  bpmRef={bpmRef}
                />
                <View style={[styles.soundGroup, styles.lineTop]}>
                  <Text style={styles.groupLabel}>카운트 표시</Text>
                  <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel="카운트 표시">
                    {BEAT_DISPLAYS.map(([key, label], i) => (
                      <Pressable
                        key={key}
                        style={[styles.segBtn, beatDisplay === i && styles.segBtnOn]}
                        accessibilityRole="radio"
                        aria-checked={beatDisplay === i}
                        onPress={() => onBeatDisplay(i)}
                      >
                        <Text style={[styles.segText, beatDisplay === i && styles.segTextOn]} numberOfLines={1}>
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <View style={[styles.rowBetween, styles.flashRow]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.flashText}>1박마다 무대 테두리 깜빡이기</Text>
                    <Text style={styles.hint}>음악 없이 화면만 봐도 1박을 알 수 있어요</Text>
                  </View>
                  <Pressable style={[styles.togglePill, flashOne && styles.togglePillOn]} onPress={() => onFlashOne(!flashOne)}>
                    <Text style={[styles.toggleText, flashOne && { color: colors.bg }]}>{flashOne ? "켬" : "끔"}</Text>
                  </Pressable>
                </View>
                {bpm ? (
                  <>
                    <View style={styles.soundGroup}>
                      <Text style={styles.groupLabel}>박 소리</Text>
                      <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel="박 소리">
                        {SOUND_MODES.map(([mode, label]) => (
                          <Pressable
                            key={mode}
                            style={[styles.segBtn, sound === mode && styles.segBtnOn]}
                            accessibilityRole="radio"
                            aria-checked={sound === mode}
                            onPress={() => {
                              onMetronome(mode !== "off");
                              onMusicOff(mode === "only");
                            }}
                          >
                            <Text style={[styles.segText, sound === mode && styles.segTextOn]} numberOfLines={1}>
                              {label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={styles.soundGroup}>
                      <Text style={styles.groupLabel}>메트로놈 볼륨</Text>
                      <View style={[styles.volumeRow, sound === "off" && { opacity: 0.45 }]}>
                        <Pressable
                          style={styles.muteBtn}
                          accessibilityRole="button"
                          accessibilityLabel={clickVolume > 0 ? "메트로놈 음소거" : "메트로놈 소리 켜기"}
                          onPress={() => onClickVolume(clickVolume > 0 ? 0 : SETTINGS.clickVolume.fallback)}
                        >
                          <Ionicons name={clickVolume > 0 ? "volume-medium-outline" : "volume-mute-outline"} size={17} color={colors.text} />
                        </Pressable>
                        <Slider style={{ flex: 1 }} value={clickVolume} onChange={onClickVolume} label="메트로놈 볼륨" />
                        <Text style={styles.volumeValue}>{Math.round(clickVolume * 100)}</Text>
                      </View>
                    </View>
                  </>
                ) : (
                  <Text style={styles.hint}>템포를 정하면 박 소리를 낼 수 있어요.</Text>
                )}
              </View>
            </>
          )}
          </View>
        </ScrollView>
        </View>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

/** 박 소리: 끔 · 음악과 함께 · 음악 끄고 박 소리만 */
type SoundMode = "off" | "on" | "only";
const SOUND_MODES: [SoundMode, string][] = [
  ["off", "끔"],
  ["on", "음악 + 메트로놈"],
  ["only", "메트로놈만"],
];

/** PC/패드 말풍선이 창 아래(시스템 막대 위)에서 떨어진 거리 */
const POP_BOTTOM = 120;

const styles = StyleSheet.create({
  sheetBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheetPanel: {
    width: "100%",
    height: "86%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.35)",
    marginTop: 8,
  },
  popBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  popPanel: {
    width: 400,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: "700" },
  close: { color: colors.textSub, fontSize: 15, fontWeight: "600" },
  tabs: { flexDirection: "row", padding: 12, gap: 8 },
  tab: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.sm, paddingVertical: 9, alignItems: "center", borderWidth: 1, borderColor: colors.border },
  tabOn: { backgroundColor: colors.text, borderColor: colors.text },
  tabText: { color: colors.textSub, fontSize: 13, fontWeight: "700" },
  scrollBox: { flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", gap: 8, alignItems: "center" },
  meta: { color: colors.textSub, fontSize: 13 },
  hint: { color: colors.textMuted, fontSize: 12 },
  failed: { color: colors.danger, fontSize: 12 },
  link: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  accentVal: { color: colors.accent, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  btn: { backgroundColor: colors.surface2, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, alignItems: "center" },
  btnText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  chip: { flex: 1, backgroundColor: colors.bg, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingVertical: 9, alignItems: "center" },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  togglePill: { backgroundColor: colors.surface2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  togglePillOn: { backgroundColor: colors.accent },
  toggleText: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  loopBtn: { flex: 1, backgroundColor: colors.bg, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: 10, alignItems: "center", gap: 2 },
  loopVal: { color: colors.text, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  primaryBtn: { backgroundColor: colors.text, borderRadius: radius.sm, paddingVertical: 11, paddingHorizontal: 12, alignItems: "center" },
  primaryBtnText: { color: colors.bg, fontSize: 13, fontWeight: "700" },
  beatBody: { gap: 18 },
  beatBodyOff: { opacity: 0.4, pointerEvents: "none" },
  lineTop: { paddingTop: 14, borderTopWidth: 1, borderColor: colors.border },
  flashRow: { gap: 12 },
  flashText: { color: colors.text, fontSize: 14, marginBottom: 2 },
  soundGroup: { gap: 8 },
  groupLabel: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  // 웹 .fmSeg (10-sheets.css): 둥근 알약 안에 나란히
  seg: { flexDirection: "row", gap: 2, padding: 3, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.07)" },
  segBtn: { flex: 1, minWidth: 0, minHeight: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingVertical: 6 },
  segBtnOn: { backgroundColor: colors.surface, boxShadow: "0 1px 3px rgba(0,0,0,0.2)" },
  segText: { color: colors.textSub, fontSize: 13, fontVariant: ["tabular-nums"] },
  segTextOn: { color: colors.text, fontWeight: "700" },
  volumeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  muteBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  volumeValue: { minWidth: 29, textAlign: "right", color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
