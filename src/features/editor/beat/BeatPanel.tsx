import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import { PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from "react-native";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors, radius } from "@/lib/theme";
import { cleanBpm, gridSectionAt, tapTempo } from "@/model/formationModel";
import type { Ticker } from "@/model/ticker";
import type { TempoChange, TempoGrid } from "@/model/types";
import { BeatWave } from "./BeatWave";
import type { TempoActions } from "./useTempoEditor";

type Section = { startMs: number; bpm: number; offsetMs: number };
type TextInputRef = RefObject<ComponentRef<typeof TextInput> | null>;

type Props = {
  tempo: { actions: TempoActions; analyzing: boolean; message: string };
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: TempoChange[];
  grid: TempoGrid | null;
  audioUri: string | null;
  durationMs: number;
  /** 재생 위치. 재생 중 프레임마다 바뀌는 막대 · 파형만 구독한다 */
  time: Ticker;
  playing: boolean;
  onSeek: (ms: number) => void;
  /** 박자 카운트를 켜고 카운트 없이 지금 위치부터 튼다 */
  onListen: () => void;
  onPause: () => void;
  /** 옆으로 끄는 동안 바깥 세로 스크롤을 멈춘다 */
  onLock: (locked: boolean) => void;
  /** 키보드가 올라오면 이 칸이 보이게 바깥에서 스크롤한다 */
  bpmRef: TextInputRef;
};

/** 구간 시작 표시: 92500 → "1:32" */
function formatClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 박자 카운트 "박 맞추기" (웹 BeatModal.jsx sync 탭): 템포 구간 · 파형 · 1박 자리. 재생 중 매 프레임 바뀌는 것은 막대 · 파형뿐이다 */
export function BeatPanel({
  tempo,
  bpm,
  beatOffsetMs,
  tempoChanges,
  grid,
  audioUri,
  durationMs,
  time,
  playing,
  onSeek,
  onListen,
  onPause,
  onLock,
  bpmRef,
}: Props) {
  const { actions } = tempo;
  // 고른 구간의 BPM · 1박을 고친다. 재생 위치가 다른 구간으로 넘어가면 그 구간을 고른다
  const nowSec = useTicker(time, (t) => (grid ? gridSectionAt(t, grid) : 0));
  const [picked, setPicked] = useState(nowSec);
  useEffect(() => setPicked(nowSec), [nowSec]);
  const count = bpm ? tempoChanges.length + 1 : 0;
  const sec = Math.min(picked, Math.max(0, count - 1));
  const current = sec > 0 ? tempoChanges[sec - 1] : { bpm, offsetMs: beatOffsetMs };

  const onShift = useCallback(
    (i: number, deltaMs: number) => {
      setPicked(i);
      actions.nudgeBeat(deltaMs, i);
    },
    [actions],
  );
  const onMoveBoundary = useCallback(
    (i: number, atMs: number) => {
      actions.moveSection(i, atMs);
      setPicked(i);
    },
    [actions],
  );

  return (
    <View style={styles.group}>
      <TempoControls
        actions={actions}
        analyzing={tempo.analyzing}
        message={tempo.message}
        canAnalyze={audioUri != null}
        sec={sec}
        count={count}
        secBpm={current.bpm}
        onPick={setPicked}
        playing={playing}
        onListen={onListen}
        onPause={onPause}
        bpmRef={bpmRef}
      />
      <SectionBar
        bpm={bpm}
        tempoChanges={tempoChanges}
        durationMs={durationMs}
        time={time}
        sec={sec}
        onSeek={onSeek}
        onLock={onLock}
      />
      {bpm ? null : <Text style={styles.hintCenter}>먼저 위에서 BPM을 정해 주세요</Text>}
      <BeatWave
        audioUri={audioUri}
        grid={grid}
        time={time}
        onSeek={onSeek}
        onShift={onShift}
        onMoveBoundary={onMoveBoundary}
        onLock={onLock}
      />
      <OneBeatBar
        actions={actions}
        sec={sec}
        hasBpm={bpm != null}
        offsetMs={current.offsetMs}
        playing={playing}
        onListen={onListen}
        onPause={onPause}
      />
      {/* 웹은 파형 위에 두지만, 폰 폭에선 세 줄이 되어 막대와 파형 사이를 벌리므로 맨 아래에 */}
      {bpm ? (
        <Text style={[styles.hint, styles.guide]}>
          빨간 선 1박 · 보라 선 구간 시작 · 끌어서 옮기기
        </Text>
      ) : null}
    </View>
  );
}

/** 구간 제목 · BPM · 자동 / 수동으로 찾기 */
const TempoControls = memo(function TempoControls({
  actions,
  analyzing,
  message,
  canAnalyze,
  sec,
  count,
  secBpm,
  onPick,
  playing,
  onListen,
  onPause,
  bpmRef,
}: {
  actions: TempoActions;
  analyzing: boolean;
  message: string;
  canAnalyze: boolean;
  sec: number;
  count: number;
  secBpm: number | null;
  onPick: Dispatch<SetStateAction<number>>;
  playing: boolean;
  onListen: () => void;
  onPause: () => void;
  bpmRef: TextInputRef;
}) {
  const [bpmText, setBpmText] = useState(secBpm ? String(secBpm) : "");
  useEffect(() => setBpmText(secBpm ? String(secBpm) : ""), [sec, secBpm]);

  // 수동으로 찾기: 음악에 맞춰 박마다 누른 시각(실제 시계). 2초 넘게 쉬면 새로 센다
  const [tapOpen, setTapOpen] = useState(false);
  const [taps, setTaps] = useState<number[]>([]);
  useEffect(() => setTaps([]), [sec]);
  const tapResult = tapTempo(taps, null) as { bpm: number } | null;
  const tap = () => {
    const now = Date.now();
    setTaps((prev) => (prev.length && now - prev[prev.length - 1] > 2000 ? [now] : [...prev.slice(-15), now]));
  };

  return (
    <>
      <View style={styles.head}>
        <Text style={styles.label}>{count > 1 ? `템포 구간 ${sec + 1} / ${count}` : "템포 · 박 위치"}</Text>
        {count > 0 ? (
          <Pressable
            style={styles.headBtn}
            accessibilityRole="button"
            onPress={() => {
              const i = actions.addSection();
              if (i != null) onPick(i);
            }}
          >
            <Ionicons name="cut-outline" size={13} color={colors.text} />
            <Text style={styles.headBtnText}>여기서 템포 전환</Text>
          </Pressable>
        ) : null}
        {sec > 0 ? (
          <Pressable
            style={[styles.headBtn, styles.headBtnIcon]}
            accessibilityRole="button"
            accessibilityLabel={`구간 ${sec + 1} 지우기`}
            onPress={() => {
              actions.removeSection(sec);
              onPick(sec - 1);
            }}
          >
            <Ionicons name="trash-outline" size={13} color="#ff655c" />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.tempoRow}>
        <View style={styles.bpmBox}>
          <TextInput
            ref={bpmRef}
            style={styles.bpmInput}
            value={bpmText}
            onChangeText={setBpmText}
            onEndEditing={() => {
              const text = bpmText.trim();
              actions.changeBpm(text, sec);
              // 범위를 벗어난 값은 받아들여지지 않으니 원래 값으로
              if (text && cleanBpm(text) == null) setBpmText(secBpm ? String(secBpm) : "");
            }}
            placeholder="—"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            maxLength={6}
            accessibilityLabel={count > 1 ? `구간 ${sec + 1} BPM` : "BPM"}
          />
          <Text style={styles.bpmUnit}>BPM</Text>
        </View>
        <TempoButton text="÷2" label="절반" disabled={!secBpm} onPress={() => secBpm && actions.changeBpm(secBpm / 2, sec)} />
        <TempoButton text="×2" label="두 배" disabled={!secBpm} onPress={() => secBpm && actions.changeBpm(secBpm * 2, sec)} />
        <View style={{ flex: 1 }} />
        <TempoButton
          icon="sparkles-outline"
          text={analyzing ? "분석 중…" : "자동"}
          label={count > 1 ? "이 구간 템포를 음원에서 찾기" : "음원에서 템포 찾기"}
          disabled={!canAnalyze || analyzing}
          onPress={() => void actions.analyze(sec)}
        />
        <TempoButton
          icon="hand-left-outline"
          text="수동"
          label="박마다 눌러서 템포 찾기"
          on={tapOpen}
          onPress={() => {
            setTapOpen((open) => !open);
            setTaps([]);
          }}
        />
      </View>

      {tapOpen ? (
        <View style={styles.tapBox}>
          <Text style={styles.hint}>
            박자에 맞춰 네 번 이상 누르기
          </Text>
          <View style={styles.row}>
            <Pressable
              style={styles.tapPlay}
              onPress={playing ? onPause : onListen}
              accessibilityRole="button"
              accessibilityLabel={playing ? "멈추기" : "재생"}
            >
              <Ionicons name={playing ? "pause" : "play"} size={18} color={colors.text} />
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.tapPad, pressed && styles.tapPadOn]}
              onPressIn={tap}
              accessibilityRole="button"
              {...WEB_NO_DELAY}
            >
              <Text style={styles.tapNum}>{tapResult ? tapResult.bpm : taps.length || "탭"}</Text>
              <Text style={styles.tapSmall}>{tapResult ? "BPM" : taps.length ? "번" : "박마다"}</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <Pressable style={[styles.tapBtn, !taps.length && styles.off]} disabled={!taps.length} onPress={() => setTaps([])}>
              <Text style={styles.tapBtnText}>다시</Text>
            </Pressable>
            <Pressable
              style={[styles.tapBtn, tapResult ? styles.tapApply : styles.off]}
              disabled={!tapResult}
              onPress={() => {
                if (tapResult) actions.changeBpm(tapResult.bpm, sec);
                setTaps([]);
                setTapOpen(false);
              }}
            >
              <Text style={[styles.tapBtnText, tapResult && { color: colors.bg }]}>
                {tapResult ? `${tapResult.bpm} BPM 적용` : "적용"}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}
    </>
  );
});

function TempoButton({
  icon,
  text,
  label,
  on = false,
  disabled = false,
  onPress,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  text: string;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.tempoBtn, on && styles.tempoBtnOn, disabled && styles.off]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon ? <Ionicons name={icon} size={14} color={colors.text} /> : null}
      <Text style={styles.tempoBtnText}>{text}</Text>
    </Pressable>
  );
}

/** 구간 막대 = 재생바: 곡 전체를 구간 길이대로 */
function SectionBar({
  bpm,
  tempoChanges,
  durationMs,
  time,
  sec,
  onSeek,
  onLock,
}: {
  bpm: number | null;
  tempoChanges: TempoChange[];
  durationMs: number;
  time: Ticker;
  sec: number;
  onSeek: (ms: number) => void;
  onLock: (locked: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const total = Math.max(durationMs || 0, (tempoChanges[tempoChanges.length - 1]?.atMs ?? 0) + 30000, 1);
  const scrub = useRef((_x: number) => {});
  scrub.current = (x: number) => {
    if (width) onSeek(Math.min(1, Math.max(0, x / width)) * total);
  };
  const lock = useRef(onLock);
  lock.current = onLock;
  const clock = useTicker(time, formatClock);
  const headX = useTicker(time, (t) => Math.round(Math.min(1, Math.max(0, t / total)) * width));
  const startX = useRef(0);
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        lock.current(true);
        startX.current = e.nativeEvent.locationX;
        scrub.current(startX.current);
      },
      onPanResponderMove: (_e, g) => scrub.current(startX.current + g.dx),
      onPanResponderRelease: () => lock.current(false),
      onPanResponderTerminate: () => lock.current(false),
    }),
  );

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="재생 위치"
      aria-valuetext={clock}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        onSeek(Math.min(total, Math.max(0, time.get() + (e.nativeEvent.actionName === "increment" ? 5000 : -5000))))
      }
    >
      <View style={[styles.bar, WEB_NO_TOUCH]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}>
        <Segments bpm={bpm} tempoChanges={tempoChanges} total={total} sec={sec} />
        <View style={[styles.barHead, { left: headX - 1 }]} />
      </View>
      <View style={styles.times}>
        <Text style={styles.time}>{clock}</Text>
        <Text style={styles.time}>{formatClock(total)}</Text>
      </View>
    </View>
  );
}

const Segments = memo(function Segments({
  bpm,
  tempoChanges,
  total,
  sec,
}: {
  bpm: number | null;
  tempoChanges: TempoChange[];
  total: number;
  sec: number;
}) {
  if (!bpm) return null;
  const sections: Section[] = [
    { startMs: 0, bpm, offsetMs: 0 },
    ...tempoChanges.map((c) => ({ startMs: c.atMs, bpm: c.bpm, offsetMs: c.offsetMs })),
  ];
  return (
    <View style={styles.segs}>
      {sections.map((s, i) => (
        <View
          key={s.startMs}
          style={[
            styles.seg,
            { flexGrow: ((sections[i + 1]?.startMs ?? total) - s.startMs) / total },
            i > 0 && styles.segNext,
            i % 2 === 1 && styles.segAlt,
            sec === i && styles.segOn,
          ]}
        >
          <Text style={[styles.segText, sec === i && { color: colors.text }]} numberOfLines={1}>
            {sections.length > 1 ? <Text style={styles.segNo}>{i + 1} </Text> : null}
            {s.bpm}
          </Text>
        </View>
      ))}
    </View>
  );
});

/** 재생 · 1박 미세 조정 · 여기를 1박으로 */
const OneBeatBar = memo(function OneBeatBar({
  actions,
  sec,
  hasBpm,
  offsetMs,
  playing,
  onListen,
  onPause,
}: {
  actions: TempoActions;
  sec: number;
  hasBpm: boolean;
  offsetMs: number;
  playing: boolean;
  onListen: () => void;
  onPause: () => void;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        style={[styles.play, !playing && styles.playGo, !playing && !hasBpm && styles.off]}
        disabled={!playing && !hasBpm}
        onPress={playing ? onPause : onListen}
        accessibilityRole="button"
        accessibilityLabel={playing ? "멈추기" : "들어보기"}
      >
        <Ionicons name={playing ? "pause" : "play"} size={18} color={playing ? colors.text : colors.bg} />
      </Pressable>
      {hasBpm ? (
        <>
          <View style={styles.nudge}>
            <Pressable style={styles.nudgeBtn} onPress={() => actions.nudgeBeat(-10, sec)} accessibilityRole="button" accessibilityLabel="10ms 앞으로">
              <Ionicons name="remove" size={16} color={colors.text} />
            </Pressable>
            <Text style={styles.nudgeText}>{(offsetMs / 1000).toFixed(2)}s</Text>
            <Pressable style={styles.nudgeBtn} onPress={() => actions.nudgeBeat(10, sec)} accessibilityRole="button" accessibilityLabel="10ms 뒤로">
              <Ionicons name="add" size={16} color={colors.text} />
            </Pressable>
          </View>
          <Pressable style={styles.mark} onPress={() => actions.markBeatOne(sec)} accessibilityRole="button">
            <Text style={styles.markText} numberOfLines={1}>
              여기를 1박으로
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
});

const INK_07 = "rgba(236,236,238,0.07)";
/** 웹 Pressable 은 50ms 보다 짧게 누르면 onPressIn 을 버린다 (가볍게 두드린 박이 빠짐) */
const WEB_NO_DELAY = Platform.OS === "web" ? { delayPressIn: 0 } : null;
const WEB_NO_TOUCH = Platform.OS === "web" ? ({ touchAction: "none", cursor: "pointer" } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  group: { gap: 10 },
  off: { opacity: 0.4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  hint: { color: colors.textSub, fontSize: 12 },
  guide: { marginTop: 2, lineHeight: 17 },
  hintCenter: { color: colors.textSub, fontSize: 13, lineHeight: 18, textAlign: "center" },
  message: { color: colors.textSub, fontSize: 13, lineHeight: 18 },

  // .fmSecHead
  head: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 },
  label: { flex: 1, color: colors.textSub, fontSize: 13, fontWeight: "600" },
  headBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  headBtnIcon: { width: 28, paddingHorizontal: 0, justifyContent: "center" },
  headBtnText: { color: colors.text, fontSize: 12, fontWeight: "600" },

  // .fmSecTempo
  tempoRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  bpmBox: { flexDirection: "row", alignItems: "center", gap: 4, height: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: INK_07 },
  bpmInput: {
    width: 48,
    height: 36,
    padding: 0,
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  bpmUnit: { color: colors.textSub, fontSize: 12, fontWeight: "600" },
  tempoBtn: { flexDirection: "row", alignItems: "center", gap: 4, height: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: INK_07 },
  tempoBtnOn: { backgroundColor: "rgba(167,139,250,0.35)" },
  tempoBtnText: { color: colors.text, fontSize: 13, fontWeight: "600" },

  // .fmTapFind
  tapBox: { gap: 8, padding: 10, borderRadius: 12, backgroundColor: "rgba(236,236,238,0.05)" },
  tapPlay: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  tapPad: {
    flex: 1,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.16)",
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  tapPadOn: { backgroundColor: "rgba(236,236,238,0.12)" },
  tapNum: { color: colors.text, fontSize: 24, lineHeight: 30, fontWeight: "800", fontVariant: ["tabular-nums"] },
  tapSmall: { color: colors.textSub, fontSize: 11, fontWeight: "600" },
  tapBtn: {
    flex: 1,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  tapApply: { backgroundColor: colors.text },
  tapBtnText: { color: colors.text, fontSize: 13, fontWeight: "600" },

  // .fmSecBar
  bar: { height: 32, borderRadius: 8, backgroundColor: "rgba(236,236,238,0.06)" },
  segs: { ...StyleSheet.absoluteFill, flexDirection: "row", borderRadius: 8, overflow: "hidden", pointerEvents: "none" },
  seg: { flexBasis: 0, justifyContent: "center", paddingLeft: 8, overflow: "hidden", backgroundColor: "rgba(236,236,238,0.06)" },
  segNext: { borderLeftWidth: 2, borderLeftColor: colors.tempo },
  segAlt: { backgroundColor: "rgba(167,139,250,0.14)" },
  segOn: { backgroundColor: "rgba(167,139,250,0.4)" },
  segText: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"] },
  segNo: { color: colors.text, fontWeight: "800" },
  barHead: { position: "absolute", top: -4, bottom: -4, width: 2, borderRadius: 1, backgroundColor: colors.text, pointerEvents: "none" },
  times: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  time: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"] },

  // .fmFirst__bar
  play: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,236,238,0.1)" },
  playGo: { backgroundColor: colors.text },
  nudge: { flexDirection: "row", alignItems: "center", height: 40, borderRadius: radius.pill, backgroundColor: INK_07 },
  nudgeBtn: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  nudgeText: { minWidth: 54, textAlign: "center", color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  mark: {
    flex: 1,
    height: 40,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  markText: { color: colors.text, fontSize: 13, fontWeight: "600" },
});
