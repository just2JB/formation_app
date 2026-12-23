import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from "react-native";
import { MODAL_PROPS } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { landSheetSize, useEditorLayout } from "@/lib/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/useKeyboardInset";
import type { TempoActions, TempoChange } from "@/lib/useTempoEditor";
import { formatTime, gridSectionAt } from "@/model/formationModel";
import { BeatDisplayPanel, type BeatDisplayProps } from "./BeatDisplayPanel";
import { BeatPanel } from "./BeatPanel";
import type { TempoGrid } from "./BeatWave";
import { PillSwitch } from "./OptionSheet";
import { PlaybackCards, type PlaybackCardsProps } from "./PlaybackCards";

/** 처음 여는 화면: 재생 설정 · 박자 카운트 */
export type PlaybackTab = "playback" | "beat";

type Props = Omit<PlaybackCardsProps, "bpmNow" | "onOpenBeat"> &
  Omit<BeatDisplayProps, "hasBpm"> & {
    visible: boolean;
    initialTab: PlaybackTab;
    onClose: () => void;
    onBeatEnabled: (on: boolean) => void;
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

type BeatTab = "sync" | "display";

/**
 * 재생 설정 · 박자 카운트 시트. 내용만큼만 올라오고, 넘치면 안에서 스크롤한다.
 * - 재생 설정 (웹 AudioBar.jsx 시트): 재생 옵션 타일 · 음원 카드
 * - 박자 카운트 (웹 BeatModal.jsx): 제목 줄에 켜기 스위치, 탭 두 개 (박 맞추기 · 표시와 소리)
 * 웹은 박자 카운트를 시트 위에 따로 띄우지만, 앱은 같은 시트 안에서 넘어갔다가 뒤로 돌아온다.
 */
export function PlaybackBeatModal(p: Props) {
  const { visible, initialTab, onClose, beatEnabled, bpm, grid, timeMs } = p;
  // 폰 가로(21-landscape.css .fmOptSheet)는 폭이 넓어도 아래 창 · 가운데 좁게 · 손잡이 없음
  const { width, height, wide, land } = useEditorLayout();
  const [view, setView] = useState(initialTab);
  const [tab, setTab] = useState<BeatTab>("sync");
  const beat = view === "beat";
  /** 재생 설정에서 넘어왔으면 뒤로 돌아갈 곳이 있다 */
  const canGoBack = beat && initialTab === "playback";
  const goBack = () => setView("playback");

  // 창은 그대로 두고 본문만 키보드 위까지로 줄인 뒤, BPM 칸이 가려졌으면 보이게 올린다
  const keyboard = useKeyboardInset();
  const { bottom: bar } = useBarInsets();
  const popBottom = POP_BOTTOM + bar;
  const covered = wide ? Math.max(0, keyboard - popBottom) : keyboard > 0 ? keyboard : bar;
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
  // 파형 · 구간 막대를 옆으로 끄는 동안엔 본문이 따라 움직이지 않게
  const [scrollLocked, setScrollLocked] = useState(false);
  // 탭을 오갈 때 시트 높이가 달라져 탭 단추가 움직이지 않게, 짧은 탭도 박 맞추기만큼 차지한다
  const [syncH, setSyncH] = useState(0);

  const bpmNow = grid ? grid[gridSectionAt(timeMs, grid)].bpm : bpm;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={wide ? "fade" : "slide"}
      onRequestClose={canGoBack ? goBack : onClose}
      {...MODAL_PROPS}
    >
      <View style={wide ? [styles.popBackdrop, { paddingBottom: popBottom }] : styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <View
          style={[
            wide
              ? [styles.popPanel, { maxHeight: Math.min(640, height - 150) }]
              : [styles.sheetPanel, land && { ...landSheetSize(width, height), height: undefined, maxHeight: height - 8 }],
            { paddingBottom: covered },
          ]}
          accessibilityViewIsModal
          accessibilityLabel={beat ? "박자 카운트" : "재생 설정"}
        >
          {!wide && !land ? <View style={styles.handle} /> : null}
          {beat ? (
            <>
              <View style={[styles.head, canGoBack && styles.headBack]}>
                {canGoBack ? <HeadButton icon="chevron-back" label="재생 설정으로" onPress={goBack} /> : null}
                <Text style={styles.title} accessibilityRole="header">
                  박자 카운트
                </Text>
                <PillSwitch label={beatEnabled ? "켜짐" : "꺼짐"} value={beatEnabled} tone={colors.ok} onChange={p.onBeatEnabled} />
                <HeadButton icon="close" label="닫기" onPress={onClose} />
              </View>
              <View style={styles.tabs} accessibilityRole="tablist">
                <BeatTabButton text="박 맞추기" meta={bpmNow} on={tab === "sync"} onPress={() => setTab("sync")} />
                <BeatTabButton text="표시 · 소리" on={tab === "display"} onPress={() => setTab("display")} />
              </View>
            </>
          ) : null}
          <View ref={viewRef} collapsable={false} style={styles.scrollBox}>
            <ScrollView
              ref={scrollRef}
              style={styles.scroll}
              scrollEnabled={!scrollLocked}
              keyboardShouldPersistTaps="handled"
              // 화면이 바뀌면 맨 위부터
              key={beat ? tab : view}
            >
              <View ref={bodyRef} collapsable={false}>
                {!beat ? (
                  <View style={wide ? styles.cardsPop : styles.cards}>
                    <PlaybackCards {...p} bpmNow={bpmNow} onOpenBeat={() => setView("beat")} />
                  </View>
                ) : (
                  /* 웹 .fmBeatModal__body--off: 꺼져 있으면 흐리게 · 누를 수 없게 */
                  <View
                    style={[styles.beat, tab === "display" && { minHeight: syncH }, !beatEnabled && styles.beatOff]}
                    onLayout={tab === "sync" ? (e) => setSyncH(e.nativeEvent.layout.height) : undefined}
                  >
                    {tab === "sync" && !p.canEdit ? (
                      <Text style={styles.readonly}>{tempoText(bpm, p.tempoChanges)}</Text>
                    ) : tab === "sync" ? (
                      <BeatPanel
                        tempo={p.tempo}
                        bpm={bpm}
                        beatOffsetMs={p.beatOffsetMs}
                        tempoChanges={p.tempoChanges}
                        grid={grid}
                        audioUri={p.audioUri}
                        durationMs={p.durationMs}
                        timeMs={timeMs}
                        playing={p.playing}
                        onSeek={p.onSeek}
                        onListen={p.onListen}
                        onPause={p.onPause}
                        onLock={setScrollLocked}
                        bpmRef={bpmRef}
                      />
                    ) : (
                      <BeatDisplayPanel {...p} hasBpm={bpm != null} />
                    )}
                  </View>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** 보기 전용: 정해 둔 템포만 (웹 .fmBpm__readonly). "120 BPM → 1:32부터 98 BPM" */
function tempoText(bpm: number | null, changes: TempoChange[]) {
  if (!bpm) return "박자 정보가 없어요.";
  return [`${bpm} BPM`, ...changes.map((c) => `${formatTime(c.atMs)}부터 ${c.bpm} BPM`)].join(" → ");
}

function HeadButton({ icon, label, onPress }: { icon: "chevron-back" | "close"; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.headBtn, pressed && styles.headBtnPressed]}
      hitSlop={6}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

function BeatTabButton({ text, meta, on, onPress }: { text: string; meta?: number | null; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.tab} onPress={onPress} accessibilityRole="tab" aria-selected={on}>
      <Text style={[styles.tabText, on && { color: colors.text }]}>{text}</Text>
      {meta ? <Text style={styles.tabMeta}>{meta}</Text> : null}
      {on ? <View style={styles.tabLine} /> : null}
    </Pressable>
  );
}

/** PC/패드 말풍선이 창 아래(시스템 막대 위)에서 떨어진 거리 */
const POP_BOTTOM = 120;

// 08-beat.css (.fmBeatModal__*) · 10-sheets.css · 18-motion.css (시트 · 모달 색 통일)
const styles = StyleSheet.create({
  sheetBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheetPanel: {
    width: "100%",
    maxHeight: "92%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    marginTop: 10,
    marginBottom: 2,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.45)",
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
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8, paddingBottom: 4, paddingLeft: 18, paddingRight: 10 },
  headBack: { paddingLeft: 8, gap: 4 },
  headBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  headBtnPressed: { backgroundColor: "rgba(236,236,238,0.1)" },
  title: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  tabs: { flexDirection: "row", gap: 4, marginHorizontal: 16, borderBottomWidth: 1, borderColor: colors.surface2 },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 11, paddingHorizontal: 12 },
  tabText: { color: colors.textSub, fontSize: 14, fontWeight: "600" },
  tabMeta: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"] },
  tabLine: { position: "absolute", left: 8, right: 8, bottom: -1, height: 2, borderRadius: 2, backgroundColor: colors.text },
  // 내용만큼만 커지고, 넘치면 안에서 스크롤
  scrollBox: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  cards: { gap: 10, paddingTop: 8, paddingHorizontal: 10, paddingBottom: 12 },
  cardsPop: { paddingVertical: 4, paddingHorizontal: 6 },
  beat: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  readonly: { color: colors.textSub, fontSize: 14, lineHeight: 21 },
  beatOff: { opacity: 0.4, pointerEvents: "none" },
});
