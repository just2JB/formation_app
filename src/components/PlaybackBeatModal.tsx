import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "@/lib/theme";
import type { LoopRange } from "@/lib/usePlayback";
import {
  COUNTDOWN_OPTIONS,
  COUNT_5678,
  RATE_PRESETS,
  TEMPO_GAP_MS,
  clampRate,
  cleanBpm,
  countInLabel,
  earliestBarOffset,
  formatRate,
  formatTime,
  gridSectionAt,
  sectionBarOffset,
  tapTempo,
  tempoGrid,
} from "@/model/formationModel";
import { MODAL_PROPS } from "@/lib/dialogs";
import { landSheetSize, useEditorLayout } from "@/lib/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/useKeyboardInset";

export type TempoChange = { atMs: number; bpm: number; offsetMs: number };

type Props = {
  visible: boolean;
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
  // 박자 / 템포 구간
  beatEnabled: boolean;
  onBeatEnabled: (on: boolean) => void;
  flashOne: boolean;
  onFlashOne: (on: boolean) => void;
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: TempoChange[];
  timeMs: number;
  playing: boolean;
  onTogglePlay: () => void;
  onUpdateTempo: (next: { bpm: number | null; beatOffsetMs: number; tempoChanges: TempoChange[] }) => void;
};

function formatClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * 웹 PlaybackSettings.jsx + BeatModal.jsx + AudioBar(로컬) 통합 이식:
 * - 탭 1: 재생 옵션 (배속 · 구간 반복 · 재생 전 카운트 · 로컬 음원)
 * - 탭 2: 박자 카운트 (BPM · 수동 탭 템포 · 템포 구간 추가/삭제 · 1박 맞추기 · 표시 옵션)
 */
export function PlaybackBeatModal({
  visible,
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
  beatEnabled,
  onBeatEnabled,
  flashOne,
  onFlashOne,
  bpm,
  beatOffsetMs,
  tempoChanges,
  timeMs,
  playing,
  onTogglePlay,
  onUpdateTempo,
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
  const [tab, setTab] = useState<"playback" | "beat">("playback");
  const [pickedSec, setPickedSec] = useState(0);
  const [tapOpen, setTapOpen] = useState(false);
  const [taps, setTaps] = useState<number[]>([]);
  const lastTapWall = useRef(0);

  const grid = bpm ? tempoGrid(bpm, beatOffsetMs, tempoChanges) : null;
  const sections = bpm
    ? [{ startMs: 0, bpm, offsetMs: beatOffsetMs }, ...tempoChanges.map((c) => ({ startMs: c.atMs, bpm: c.bpm, offsetMs: c.offsetMs }))]
    : [];
  const sec = Math.min(pickedSec, Math.max(0, sections.length - 1));
  const secBpm = sections[sec]?.bpm ?? bpm;
  const secOne = sections[sec]?.offsetMs ?? beatOffsetMs;
  const [bpmText, setBpmText] = useState(secBpm ? String(secBpm) : "");

  useEffect(() => {
    if (grid) setPickedSec(gridSectionAt(timeMs, grid));
  }, [grid, timeMs]);

  useEffect(() => {
    setBpmText(secBpm ? String(secBpm) : "");
  }, [sec, secBpm, visible]);

  const tapResult = tapTempo(taps, null) as { bpm: number; offsetMs: number } | null;

  const handleTap = () => {
    const now = Date.now();
    const fresh = lastTapWall.current && now - lastTapWall.current > 2000;
    lastTapWall.current = now;
    setTaps((prev) => (fresh ? [now] : [...prev.slice(-15), now]));
  };

  const applyBpm = (raw: number | string, sectionIdx: number) => {
    const cleaned = cleanBpm(raw);
    if (sectionIdx === 0) {
      if (!cleaned) {
        onUpdateTempo({ bpm: null, beatOffsetMs: 0, tempoChanges: [] });
      } else {
        onUpdateTempo({
          bpm: cleaned,
          beatOffsetMs: earliestBarOffset(beatOffsetMs, cleaned),
          tempoChanges,
        });
      }
      return;
    }
    if (!cleaned || !bpm) return;
    const nextChanges = tempoChanges.map((c, i) =>
      i === sectionIdx - 1 ? { ...c, bpm: cleaned, offsetMs: sectionBarOffset(c.offsetMs, c.atMs, cleaned) } : c,
    );
    onUpdateTempo({ bpm, beatOffsetMs, tempoChanges: nextChanges });
  };

  const applyOffset = (nextOffset: number, sectionIdx: number) => {
    if (!bpm) return;
    if (sectionIdx === 0) {
      onUpdateTempo({ bpm, beatOffsetMs: earliestBarOffset(nextOffset, bpm), tempoChanges });
      return;
    }
    const target = tempoChanges[sectionIdx - 1];
    if (!target) return;
    const nextChanges = tempoChanges.map((c, i) =>
      i === sectionIdx - 1 ? { ...c, offsetMs: sectionBarOffset(nextOffset, c.atMs, c.bpm) } : c,
    );
    onUpdateTempo({ bpm, beatOffsetMs, tempoChanges: nextChanges });
  };

  const addTempoSection = () => {
    if (!bpm) return;
    const at = Math.round(Math.max(TEMPO_GAP_MS, timeMs));
    if (tempoChanges.some((c) => Math.abs(c.atMs - at) < TEMPO_GAP_MS)) return;
    const baseBpm = secBpm ?? bpm;
    const nextChange: TempoChange = { atMs: at, bpm: baseBpm, offsetMs: at };
    const nextChanges = [...tempoChanges, nextChange].sort((a, b) => a.atMs - b.atMs);
    onUpdateTempo({ bpm, beatOffsetMs, tempoChanges: nextChanges });
    const newIdx = nextChanges.findIndex((c) => c.atMs === at) + 1;
    setPickedSec(newIdx);
  };

  const removeTempoSection = (sectionIdx: number) => {
    if (sectionIdx <= 0 || !bpm) return;
    const nextChanges = tempoChanges.filter((_, i) => i !== sectionIdx - 1);
    onUpdateTempo({ bpm, beatOffsetMs, tempoChanges: nextChanges });
    setPickedSec(Math.max(0, sectionIdx - 1));
  };

  const canBeatCount = Boolean(beatEnabled && bpm);
  const unit = canBeatCount && countInBeats ? "박" : "초";
  const countOptions = unit === "박" ? COUNTDOWN_OPTIONS : COUNTDOWN_OPTIONS.filter((v: number) => v !== COUNT_5678);
  const countShown = unit === "초" && countdownSec === COUNT_5678 ? 4 : countdownSec;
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
              박자 카운트{bpm ? ` (${secBpm ?? bpm})` : ""}
            </Text>
          </Pressable>
        </View>

        <View ref={viewRef} collapsable={false} style={styles.scrollBox}>
        <ScrollView ref={scrollRef}>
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

              {/* 재생 전 카운트 */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>재생 전 카운트</Text>
                  {canBeatCount ? (
                    <Pressable
                      style={[styles.togglePill, countInBeats && styles.togglePillOn]}
                      onPress={() => onCountInBeats(!countInBeats)}
                    >
                      <Text style={[styles.toggleText, countInBeats && { color: colors.bg }]}>
                        {countInBeats ? "박자로 세기" : "초로 세기"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.rowGap}>
                  {countOptions.map((opt: number) => {
                    const on = countShown === opt;
                    return (
                      <Pressable key={opt} style={[styles.chip, on && styles.chipOn]} onPress={() => onCountdownSec(opt)}>
                        <Text style={[styles.chipText, on && { color: colors.bg }]}>{countInLabel(opt, unit)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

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
                <Text style={styles.meta} numberOfLines={1}>
                  {audioName ? audioName : "연결된 음원이 없어요"}
                </Text>
                <Pressable style={styles.primaryBtn} onPress={onPickAudio}>
                  <Text style={styles.primaryBtnText}>{audioName ? "다른 음원 고르기" : "음원 파일 불러오기"}</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              {/* 박자 켜기/끄기 & 표시 */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>박자 카운트 표시</Text>
                  <Pressable
                    style={[styles.togglePill, beatEnabled && styles.togglePillOn]}
                    onPress={() => onBeatEnabled(!beatEnabled)}
                  >
                    <Text style={[styles.toggleText, beatEnabled && { color: colors.bg }]}>
                      {beatEnabled ? "켜짐" : "꺼짐"}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.meta}>1박마다 무대 테두리 깜빡이기</Text>
                  <Pressable
                    style={[styles.togglePill, flashOne && styles.togglePillOn]}
                    onPress={() => onFlashOne(!flashOne)}
                  >
                    <Text style={[styles.toggleText, flashOne && { color: colors.bg }]}>
                      {flashOne ? "켬" : "끔"}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* 템포 · 구간 */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    {sections.length > 1 ? `템포 구간 ${sec + 1} / ${sections.length}` : "템포 · 1박 위치"}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {bpm ? (
                      <Pressable onPress={addTempoSection}>
                        <Text style={styles.link}>여기서 템포 전환</Text>
                      </Pressable>
                    ) : null}
                    {sec > 0 ? (
                      <Pressable onPress={() => removeTempoSection(sec)}>
                        <Text style={[styles.link, { color: colors.danger }]}>구간 지우기</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                {sections.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {sections.map((s, i) => (
                      <Pressable
                        key={s.startMs}
                        style={[styles.chip, sec === i && styles.chipOn, { flex: 0, paddingHorizontal: 10 }]}
                        onPress={() => setPickedSec(i)}
                      >
                        <Text style={[styles.chipText, sec === i && { color: colors.bg }]}>
                          구간 {i + 1} ({formatClock(s.startMs)} · {s.bpm})
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}

                <View style={styles.rowGap}>
                  <TextInput
                    ref={bpmRef}
                    style={styles.bpmInput}
                    value={bpmText}
                    onChangeText={setBpmText}
                    onEndEditing={() => applyBpm(bpmText, sec)}
                    placeholder="BPM"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    maxLength={6}
                  />
                  <Pressable style={styles.btn} disabled={!secBpm} onPress={() => secBpm && applyBpm(secBpm / 2, sec)}>
                    <Text style={styles.btnText}>÷2</Text>
                  </Pressable>
                  <Pressable style={styles.btn} disabled={!secBpm} onPress={() => secBpm && applyBpm(secBpm * 2, sec)}>
                    <Text style={styles.btnText}>×2</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btn, tapOpen && { backgroundColor: colors.text }]}
                    onPress={() => {
                      setTapOpen((v) => !v);
                      setTaps([]);
                    }}
                  >
                    <Text style={[styles.btnText, tapOpen && { color: colors.bg }]}>수동 탭</Text>
                  </Pressable>
                </View>

                {tapOpen ? (
                  <View style={styles.tapBox}>
                    <Text style={styles.hint}>박마다 4번 이상 누르면 BPM이 계산돼요.</Text>
                    <View style={styles.rowGap}>
                      <Pressable style={styles.btn} onPress={onTogglePlay}>
                        <Text style={styles.btnText}>{playing ? "❚❚ 멈춤" : "▶ 재생"}</Text>
                      </Pressable>
                      <Pressable style={styles.tapPad} onPress={handleTap}>
                        <Text style={styles.tapPadText}>
                          {tapResult ? `${tapResult.bpm} BPM` : taps.length ? `${taps.length}번 탭됨` : "박마다 탭"}
                        </Text>
                      </Pressable>
                    </View>
                    <View style={styles.rowGap}>
                      <Pressable style={styles.btn} onPress={() => setTaps([])} disabled={!taps.length}>
                        <Text style={styles.btnText}>다시</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.primaryBtn, { flex: 1 }, !tapResult && { opacity: 0.4 }]}
                        disabled={!tapResult}
                        onPress={() => {
                          if (!tapResult) return;
                          applyBpm(tapResult.bpm, sec);
                          setTaps([]);
                          setTapOpen(false);
                        }}
                      >
                        <Text style={styles.primaryBtnText}>
                          {tapResult ? `${tapResult.bpm} BPM 적용` : "4번 이상 탭하세요"}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {bpm ? (
                  <View style={styles.oneBeatBox}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.meta}>1박 위치 ({(secOne / 1000).toFixed(2)}s)</Text>
                      <Pressable onPress={() => applyBpm("", 0)}>
                        <Text style={[styles.link, { color: colors.danger }]}>BPM 끄기</Text>
                      </Pressable>
                    </View>
                    <View style={styles.rowGap}>
                      <Pressable style={styles.btn} onPress={() => applyOffset(secOne - 10, sec)}>
                        <Text style={styles.btnText}>−10ms</Text>
                      </Pressable>
                      <Pressable style={styles.btn} onPress={() => applyOffset(secOne + 10, sec)}>
                        <Text style={styles.btnText}>+10ms</Text>
                      </Pressable>
                      <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={() => applyOffset(timeMs, sec)}>
                        <Text style={styles.primaryBtnText}>여기를 1박으로</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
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
  bpmInput: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 9,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  tapBox: { backgroundColor: colors.bg, borderRadius: radius.sm, padding: 12, gap: 10, borderWidth: 1, borderColor: colors.border },
  tapPad: { flex: 1, backgroundColor: colors.accent, borderRadius: radius.sm, paddingVertical: 16, alignItems: "center" },
  tapPadText: { color: colors.bg, fontSize: 16, fontWeight: "800" },
  oneBeatBox: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderColor: colors.border },
});
