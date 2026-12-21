import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Polygon, Rect } from "react-native-svg";
import { colors, radius } from "@/lib/theme";
import {
  EXTRA_MAX,
  GRID_MAX,
  GRID_MIN,
  GRID_PRESETS,
  STAGE_MAX,
  STAGE_MIN,
  gridOf,
  stageFloor,
} from "@/model/formationModel";
import type { StageSpec } from "./Stage";
import { MODAL_ORIENTATIONS } from "@/lib/dialogs";
import { landSheetSize, useEditorLayout } from "@/lib/useEditorLayout";

type Props = {
  visible: boolean;
  stage: StageSpec;
  flipped: boolean;
  onToggleFlipped: () => void;
  onResize: (nextStage: StageSpec) => void;
  onStartMarking: () => void;
  onClearMarks: () => void;
  onDeleteDoc: () => void;
  onClose: () => void;
};

const SIZE_PRESETS = [
  { label: "연습실", width: 8, depth: 6 },
  { label: "기본", width: 10, depth: 8 },
  { label: "중형", width: 12, depth: 8 },
  { label: "대형", width: 16, depth: 10 },
];

const half = (v: number) => Math.round(v * 2) / 2;
const tenth = (v: number) => Math.round(v * 10) / 10;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function Stepper({
  label,
  value,
  min,
  max,
  step = 0.5,
  round = half,
  unit = "칸",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  round?: (v: number) => number;
  unit?: string;
  onChange: (next: number) => void;
}) {
  const set = (raw: number) => {
    const v = clamp(round(raw), min, max);
    if (Number.isFinite(v) && v !== value) onChange(v);
  };
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperBox}>
        <Pressable
          style={[styles.stepBtn, value <= min && { opacity: 0.3 }]}
          disabled={value <= min}
          onPress={() => set(value - step)}
        >
          <Text style={styles.stepBtnText}>−</Text>
        </Pressable>
        <Text style={styles.stepVal}>
          {value}
          {unit}
        </Text>
        <Pressable
          style={[styles.stepBtn, value >= max && { opacity: 0.3 }]}
          disabled={value >= max}
          onPress={() => set(value + step)}
        >
          <Text style={styles.stepBtnText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function StageMini({ stage }: { stage: StageSpec }) {
  const floor = stageFloor(stage) as {
    viewBox: string;
    outline: string;
    front?: { x: number; y: number; w: number; h: number } | null;
  };
  return (
    <View style={styles.miniBox}>
      <Svg width={120} height={84} viewBox={floor.viewBox} preserveAspectRatio="xMidYMid meet">
        {floor.front ? (
          <Rect x={floor.front.x} y={floor.front.y} width={floor.front.w} height={floor.front.h} fill={colors.floor} />
        ) : null}
        <Polygon points={floor.outline} fill={colors.stage} stroke={colors.accent} strokeWidth={0.18} />
      </Svg>
      <Text style={styles.miniLabel}>관객</Text>
    </View>
  );
}

/**
 * 웹 StageSettings.jsx 이식:
 * 크기 프리셋 · 가로/세로 · 격자 · 무대 아래 공간 · 돌출 무대 · 마킹/사물 · 관객 방향 · 전체 삭제
 */
export function StageSettingsModal({
  visible,
  stage,
  flipped,
  onToggleFlipped,
  onResize,
  onStartMarking,
  onClearMarks,
  onDeleteDoc,
  onClose,
}: Props) {
  // 폰 가로(21-landscape.css)는 폭이 넓어도 아래 창 · 가운데 좁게
  const { width, height, wide, land } = useEditorLayout();
  const marks = stage.marks ?? [];
  const thrust = stage.thrust ?? null;
  const update = (patch: Partial<StageSpec>) => onResize({ ...stage, ...patch });
  const updateThrust = (patch: Partial<NonNullable<StageSpec["thrust"]>>) =>
    thrust && update({ thrust: { ...thrust, ...patch } });

  const floorOn = (stage.front ?? 0) > 0 || (stage.back ?? 0) > 0 || (stage.left ?? 0) > 0 || (stage.right ?? 0) > 0;
  const offsetMax = thrust ? Math.max(0, (stage.width - thrust.width) / 2) : 0;
  const offset = thrust?.offset ?? 0;

  return (
    <Modal visible={visible} transparent animationType={wide ? "fade" : "slide"} onRequestClose={onClose} supportedOrientations={MODAL_ORIENTATIONS}>
      <View style={wide ? styles.drawerBackdrop : styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={wide ? styles.drawerPanel : [styles.sheetPanel, land && landSheetSize(width, height)]}>
          <SafeAreaView style={styles.screen} edges={wide ? ["top", "bottom"] : ["bottom"]}>
            {!wide ? <View style={styles.sheetHandle} /> : null}
            <View style={styles.header}>
          <Text style={styles.title}>무대 설정</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.close}>닫기</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {/* 크기 */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>크기</Text>
              <Text style={styles.meta}>
                {stage.width} × {stage.depth}칸
              </Text>
            </View>
            <View style={styles.presets}>
              {SIZE_PRESETS.map((p) => {
                const on = stage.width === p.width && stage.depth === p.depth;
                return (
                  <Pressable
                    key={p.label}
                    style={[styles.presetBtn, on && styles.presetBtnOn]}
                    onPress={() => !on && update({ width: p.width, depth: p.depth })}
                  >
                    <Text style={[styles.presetLabel, on && { color: colors.bg }]}>{p.label}</Text>
                    <Text style={[styles.presetSub, on && { color: colors.bg }]}>
                      {p.width}×{p.depth}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.pair}>
              <Stepper label="가로" value={stage.width} min={STAGE_MIN} max={STAGE_MAX} onChange={(width) => update({ width })} />
              <Stepper label="세로" value={stage.depth} min={STAGE_MIN} max={STAGE_MAX} onChange={(depth) => update({ depth })} />
            </View>
          </View>

          {/* 격자 */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>격자</Text>
              <Text style={styles.meta}>한 칸 {gridOf(stage)}m</Text>
            </View>
            <View style={styles.presets}>
              {GRID_PRESETS.map((p: { label: string; value: number }) => {
                const on = gridOf(stage) === p.value;
                return (
                  <Pressable
                    key={p.label}
                    style={[styles.presetBtn, on && styles.presetBtnOn]}
                    onPress={() => !on && update({ grid: p.value })}
                  >
                    <Text style={[styles.presetLabel, on && { color: colors.bg }]}>{p.label}</Text>
                    <Text style={[styles.presetSub, on && { color: colors.bg }]}>{p.value}m</Text>
                  </Pressable>
                );
              })}
            </View>
            <Stepper
              label="한 칸"
              unit="m"
              value={gridOf(stage)}
              min={GRID_MIN}
              max={GRID_MAX}
              step={0.1}
              round={tenth}
              onChange={(grid) => update({ grid })}
            />
          </View>

          {/* 무대 아래 공간 */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>무대 아래 공간</Text>
              {floorOn ? (
                <Pressable onPress={() => update({ front: 0, back: 0, left: 0, right: 0 })}>
                  <Text style={styles.link}>모두 없애기</Text>
                </Pressable>
              ) : (
                <Text style={styles.meta}>무대 둘레 바닥</Text>
              )}
            </View>
            <StageMini stage={stage} />
            <View style={styles.pair}>
              <Stepper label="뒤" value={stage.back ?? 0} min={0} max={EXTRA_MAX} onChange={(back) => update({ back })} />
              <Stepper label="앞" value={stage.front ?? 0} min={0} max={EXTRA_MAX} onChange={(front) => update({ front })} />
            </View>
            <View style={styles.pair}>
              <Stepper label="왼쪽" value={stage.left ?? 0} min={0} max={EXTRA_MAX} onChange={(left) => update({ left })} />
              <Stepper label="오른쪽" value={stage.right ?? 0} min={0} max={EXTRA_MAX} onChange={(right) => update({ right })} />
            </View>
          </View>

          {/* 돌출 무대 */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>돌출 무대</Text>
              <Pressable
                style={[styles.togglePill, thrust && styles.togglePillOn]}
                onPress={() =>
                  update({ thrust: thrust ? null : { width: Math.min(4, stage.width), depth: 2, offset: 0 } })
                }
              >
                <Text style={[styles.toggleText, thrust && { color: colors.bg }]}>{thrust ? "있음" : "없음"}</Text>
              </Pressable>
            </View>
            {thrust ? (
              <>
                <View style={styles.pair}>
                  <Stepper
                    label="폭"
                    value={thrust.width}
                    min={0.5}
                    max={stage.width}
                    onChange={(width) =>
                      updateThrust({
                        width,
                        offset: clamp(thrust.offset, -(stage.width - width) / 2, (stage.width - width) / 2),
                      })
                    }
                  />
                  <Stepper label="깊이" value={thrust.depth} min={0.5} max={EXTRA_MAX} onChange={(depth) => updateThrust({ depth })} />
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.meta}>위치</Text>
                  <Text style={styles.meta}>
                    {offset === 0 ? "가운데" : `${offset < 0 ? "왼쪽" : "오른쪽"} ${Math.abs(offset)}칸`}
                  </Text>
                </View>
                <View style={styles.presets}>
                  <Pressable style={styles.presetBtn} onPress={() => updateThrust({ offset: -offsetMax })}>
                    <Text style={styles.presetLabel}>왼쪽 끝</Text>
                  </Pressable>
                  <Pressable style={styles.presetBtn} onPress={() => updateThrust({ offset: clamp(offset - 0.5, -offsetMax, offsetMax) })}>
                    <Text style={styles.presetLabel}>← 0.5</Text>
                  </Pressable>
                  <Pressable style={styles.presetBtn} onPress={() => updateThrust({ offset: 0 })}>
                    <Text style={styles.presetLabel}>가운데</Text>
                  </Pressable>
                  <Pressable style={styles.presetBtn} onPress={() => updateThrust({ offset: clamp(offset + 0.5, -offsetMax, offsetMax) })}>
                    <Text style={styles.presetLabel}>0.5 →</Text>
                  </Pressable>
                  <Pressable style={styles.presetBtn} onPress={() => updateThrust({ offset: offsetMax })}>
                    <Text style={styles.presetLabel}>오른쪽 끝</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>

          {/* 마킹 · 사물 */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>마킹 · 사물</Text>
              {marks.length > 0 ? (
                <Pressable
                  onPress={() =>
                    Alert.alert("마킹 · 사물 모두 지우기", `${marks.length}개를 모두 지울까요?`, [
                      { text: "취소", style: "cancel" },
                      { text: "지우기", style: "destructive", onPress: onClearMarks },
                    ])
                  }
                >
                  <Text style={[styles.link, { color: colors.danger }]}>모두 지우기</Text>
                </Pressable>
              ) : (
                <Text style={styles.meta}>바닥 테이프 · 큐브 · 계단</Text>
              )}
            </View>
            <Text style={styles.meta}>
              {marks.length > 0 ? `${marks.length}개 표시됨` : "T자 · X자 · +자 · 선 · 점, 사물도 놓을 수 있어요"}
            </Text>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => {
                onClose();
                onStartMarking();
              }}
            >
              <Text style={styles.primaryBtnText}>마킹 · 사물 놓기</Text>
            </Pressable>
          </View>

          {/* 관객 방향 */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>관객 방향</Text>
              <View style={styles.segRow}>
                {[
                  { value: false, label: "아래" },
                  { value: true, label: "위" },
                ].map((opt) => {
                  const on = flipped === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      style={[styles.segBtn, on && styles.segBtnOn]}
                      onPress={() => !on && onToggleFlipped()}
                    >
                      <Text style={[styles.segText, on && { color: colors.bg }]}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <Pressable
            style={styles.dangerBtn}
            onPress={() =>
              Alert.alert("이 대형 전체 삭제", "기기에서 바로 삭제돼요.", [
                { text: "취소", style: "cancel" },
                {
                  text: "삭제",
                  style: "destructive",
                  onPress: () => {
                    onClose();
                    onDeleteDoc();
                  },
                },
              ])
            }
          >
            <Text style={styles.dangerBtnText}>이 대형 전체 삭제</Text>
          </Pressable>
        </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheetPanel: {
    width: "100%",
    height: "82%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.22)",
    marginTop: 8,
  },
  drawerBackdrop: { flex: 1, flexDirection: "row", justifyContent: "flex-start", backgroundColor: "rgba(0,0,0,0.5)" },
  drawerPanel: {
    width: 360,
    height: "100%",
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  screen: { flex: 1, backgroundColor: colors.surface },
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
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  meta: { color: colors.textSub, fontSize: 13 },
  link: { color: colors.accent, fontSize: 13, fontWeight: "600" },
  presets: { flexDirection: "row", gap: 6 },
  presetBtn: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    alignItems: "center",
    gap: 2,
  },
  presetBtnOn: { backgroundColor: colors.text, borderColor: colors.text },
  presetLabel: { color: colors.text, fontSize: 12, fontWeight: "600" },
  presetSub: { color: colors.textMuted, fontSize: 11 },
  pair: { flexDirection: "row", gap: 10 },
  stepper: { flex: 1, gap: 4 },
  stepperLabel: { color: colors.textSub, fontSize: 12 },
  stepperBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
  },
  stepBtn: { width: 32, height: 32, borderRadius: 6, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
  stepBtnText: { color: colors.text, fontSize: 16, fontWeight: "700" },
  stepVal: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  miniBox: { alignItems: "center", paddingVertical: 4 },
  miniLabel: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  togglePill: { backgroundColor: colors.surface2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  togglePillOn: { backgroundColor: colors.accent },
  toggleText: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  primaryBtn: { backgroundColor: colors.text, borderRadius: radius.sm, paddingVertical: 11, alignItems: "center" },
  primaryBtnText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
  segRow: { flexDirection: "row", gap: 6 },
  segBtn: { backgroundColor: colors.bg, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: colors.border },
  segBtnOn: { backgroundColor: colors.text, borderColor: colors.text },
  segText: { color: colors.textSub, fontSize: 13, fontWeight: "600" },
  dangerBtn: {
    marginTop: 6,
    backgroundColor: "rgba(255,101,92,0.14)",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    paddingVertical: 13,
    alignItems: "center",
  },
  dangerBtnText: { color: colors.danger, fontSize: 14, fontWeight: "700" },
});
