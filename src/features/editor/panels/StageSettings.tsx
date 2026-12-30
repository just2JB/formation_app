import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Polygon, Rect } from "react-native-svg";
import { Slider } from "@/components/Slider";
import { useSpot } from "@/features/helper/spots";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors, radius } from "@/lib/theme";
import { EXTRA_MAX, GRID_MAX, GRID_MIN, GRID_PRESETS, STAGE_MAX, STAGE_MIN, gridOf, stageFloor } from "@/model/formationModel";
import type { SpotName } from "@/model/helperTopics";
import { k, t, type Words } from "@/model/i18n";
import type { StageSpec } from "@/model/types";
import { LinkButton } from "../ui/LinkButton";
import { PillSwitch } from "../ui/OptionSheet";
import { Segments } from "../ui/Segments";
import { Stepper } from "./Stepper";

type Props = {
  stage: StageSpec;
  flipped: boolean;
  onToggleFlipped: () => void;
  onResize: (next: StageSpec) => void;
  onStartMarking: () => void;
  onClearMarks: () => void;
  onDelete: () => void;
};

type Thrust = NonNullable<StageSpec["thrust"]>;

const SIZE_PRESETS = [
  { label: k("연습실"), width: 8, depth: 6 },
  { label: k("기본#크기"), width: 10, depth: 8 },
  { label: k("중형"), width: 12, depth: 8 },
  { label: k("대형#크기"), width: 16, depth: 10 },
];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 무대 설정: 크기 · 격자 · 무대 아래 공간 · 돌출 무대 · 마킹과 사물 · 관객 방향 · 삭제 (웹 StageSettings.jsx) */
export function StageSettings({ stage, flipped, onToggleFlipped, onResize, onStartMarking, onClearMarks, onDelete }: Props) {
  const { width, depth, front = 0, back = 0, left = 0, right = 0 } = stage;
  const grid = gridOf(stage);
  const markCount = stage.marks?.length ?? 0;
  const thrust = stage.thrust ?? null;
  const update = (patch: Partial<StageSpec>) => onResize({ ...stage, ...patch });
  // 돌출 무대를 끄는 순간 적다 만 숫자가 넘어와도 다시 켜지지 않게, 늘 지금 무대를 보고 고친다
  const updateThrust = useEvent((patch: Partial<Thrust>) => thrust && update({ thrust: { ...thrust, ...patch } }));

  // 돌출 무대 위치: 끄는 동안은 작은 그림만 바꾸고, 놓으면 한 번 반영한다
  const [draft, setDraft] = useState<number | null>(null);
  // 놓을 때는 ref 를 본다: 상태는 다음 그리기에 바뀌어, 빠르게 떼면 끈 자리를 모르고 지나간다
  const draftRef = useRef<number | null>(null);
  /** 폭이 w 일 때 가운데에서 옆으로 갈 수 있는 만큼 (반 칸 단위) */
  const reach = (w: number) => Math.max(0, Math.ceil(width - w) / 2);
  const offsetMax = thrust ? reach(thrust.width) : 0;
  const offset = clamp(draft ?? thrust?.offset ?? 0, -offsetMax, offsetMax);
  const deleteRef = useSpot("stage-delete");
  const n = Math.abs(offset);
  const toEnd = n === offsetMax;
  const toLeft = toEnd ? t("왼쪽 끝") : t("왼쪽 {n}칸", { n });
  const toRight = toEnd ? t("오른쪽 끝") : t("오른쪽 {n}칸", { n });
  const place = offset === 0 ? t("가운데") : offset < 0 ? toLeft : toRight;
  const slideOffset = (at: number) => {
    draftRef.current = at;
    setDraft(at);
  };
  const commitOffset = () => {
    const at = draftRef.current;
    draftRef.current = null;
    if (at == null) return;
    if (at !== thrust?.offset) updateThrust({ offset: at });
    setDraft(null);
  };

  return (
    <>
      <Card spot="stage-size" title={t("크기")} right={t("{width} × {depth}칸", { width, depth })}>
        <Presets
          label={t("크기 프리셋")}
          items={SIZE_PRESETS.map((p) => ({
            name: t(p.label),
            value: `${p.width}×${p.depth}`,
            on: width === p.width && depth === p.depth,
            onPick: () => update({ width: p.width, depth: p.depth }),
          }))}
        />
        <View style={styles.pair}>
          <Stepper label={t("가로")} value={width} min={STAGE_MIN} max={STAGE_MAX} onChange={(v) => update({ width: v })} />
          <Stepper label={t("세로")} value={depth} min={STAGE_MIN} max={STAGE_MAX} onChange={(v) => update({ depth: v })} />
        </View>
      </Card>

      <Card spot="stage-grid" title={t("격자")} right={t("한 칸 {grid}m", { grid })}>
        <Presets
          label={t("격자 크기 추천")}
          items={GRID_PRESETS.map((p: { label: Words; value: number }) => ({
            name: t(p.label),
            value: `${p.value}m`,
            on: grid === p.value,
            onPick: () => update({ grid: p.value }),
          }))}
        />
        <Stepper label={t("한 칸")} unit="m" value={grid} min={GRID_MIN} max={GRID_MAX} step={0.1} onChange={(v) => update({ grid: v })} />
      </Card>

      <Card
        spot="stage-around"
        title={t("무대 아래 공간")}
        right={
          front + back + left + right > 0 ? (
            <LinkButton label={t("모두 없애기")} onPress={() => update({ front: 0, back: 0, left: 0, right: 0 })} />
          ) : (
            t("무대 둘레 바닥")
          )
        }
      >
        <View style={styles.cross}>
          <View style={styles.crossEnd}>
            <Stepper compact label={t("뒤")} value={back} min={0} max={EXTRA_MAX} onChange={(v) => update({ back: v })} />
          </View>
          <View style={styles.crossMid}>
            <Stepper compact label={t("왼쪽")} value={left} min={0} max={EXTRA_MAX} onChange={(v) => update({ left: v })} />
            <StageMini stage={thrust ? { ...stage, thrust: { ...thrust, offset } } : stage} />
            <Stepper compact label={t("오른쪽")} value={right} min={0} max={EXTRA_MAX} onChange={(v) => update({ right: v })} />
          </View>
          <View style={styles.crossEnd}>
            <Stepper compact label={t("앞")} value={front} min={0} max={EXTRA_MAX} onChange={(v) => update({ front: v })} />
          </View>
        </View>
      </Card>

      <Card
        spot="stage-front"
        title={t("돌출 무대")}
        right={
          <PillSwitch
            bare
            label={t("돌출 무대")}
            value={thrust != null}
            onChange={(on) => update({ thrust: on ? { width: Math.min(4, width), depth: 2, offset: 0 } : null })}
          />
        }
      >
        {thrust ? (
          <>
            <View style={styles.pair}>
              <Stepper
                label={t("폭")}
                value={thrust.width}
                min={0.5}
                max={width}
                onChange={(v) => updateThrust({ width: v, offset: clamp(thrust.offset, -reach(v), reach(v)) })}
              />
              <Stepper label={t("깊이")} value={thrust.depth} min={0.5} max={EXTRA_MAX} onChange={(v) => updateThrust({ depth: v })} />
            </View>
            {offsetMax > 0 ? (
              <View style={styles.slide}>
                <View style={styles.slideHead}>
                  <Text style={styles.meta}>{t("위치")}</Text>
                  <Text style={styles.slideValue}>{place}</Text>
                </View>
                <Slider
                  label={t("돌출 무대 위치")}
                  valueText={place}
                  min={-offsetMax}
                  max={offsetMax}
                  step={0.5}
                  center={0}
                  value={offset}
                  onChange={slideOffset}
                  onEnd={commitOffset}
                />
                <View style={styles.ends}>
                  <EndButton label={t("왼쪽 끝")} onPress={() => updateThrust({ offset: -offsetMax })} />
                  <EndButton label={t("가운데")} onPress={() => updateThrust({ offset: 0 })} />
                  <EndButton label={t("오른쪽 끝")} onPress={() => updateThrust({ offset: offsetMax })} />
                </View>
              </View>
            ) : null}
          </>
        ) : null}
      </Card>

      <Card
        spot="stage-marks"
        title={t("마킹 · 사물")}
        count={markCount}
        right={markCount > 0 ? <LinkButton label={t("모두 지우기")} onPress={onClearMarks} /> : t("바닥 테이프 · 큐브 · 계단")}
      >
        <Pressable
          style={({ pressed }) => [styles.mark, pressed && styles.markPressed]}
          onPress={onStartMarking}
          accessibilityRole="button"
        >
          <Ionicons name="brush-outline" size={15} color={colors.bg} />
          <Text style={styles.markText}>{t("마킹 · 사물 놓기")}</Text>
        </Pressable>
      </Card>

      <Card
        spot="stage-audience"
        title={t("관객 방향")}
        right={
          <View style={styles.facing}>
            <Segments
              label={t("관객 방향")}
              options={[t("아래"), t("위")]}
              picked={flipped ? 1 : 0}
              onPick={(i) => (i === 1) !== flipped && onToggleFlipped()}
            />
          </View>
        }
      />

      <Pressable ref={deleteRef} style={styles.remove} onPress={onDelete} accessibilityRole="button">
        <Ionicons name="trash-outline" size={15} color={colors.danger} />
        <Text style={styles.removeText}>{t("이 대형 전체 삭제")}</Text>
      </Pressable>
    </>
  );
}

/** 제목 줄이 있는 카드. right: 오른쪽에 놓을 글자나 버튼 */
function Card({ spot, title, count = 0, right, children }: { spot?: SpotName; title: string; count?: number; right?: ReactNode; children?: ReactNode }) {
  const spotRef = useSpot(spot ?? null);
  return (
    <View ref={spotRef} collapsable={false} style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>
          {title}
          {count > 0 ? <Text style={styles.count}> {count}</Text> : null}
        </Text>
        {typeof right === "string" ? <Text style={styles.meta}>{right}</Text> : right}
      </View>
      {children}
    </View>
  );
}

/** 자주 쓰는 값 */
function Presets({ label, items }: { label: string; items: { name: string; value: string; on: boolean; onPick: () => void }[] }) {
  return (
    <View style={styles.presets} accessibilityLabel={label}>
      {items.map(({ name, value, on, onPick }) => (
        <Pressable
          key={name}
          style={({ pressed }) => [styles.preset, pressed && styles.presetPressed, on && styles.presetOn]}
          onPress={() => !on && onPick()}
          accessibilityRole="button"
          aria-pressed={on}
        >
          <Text style={[styles.presetName, on && { color: colors.bg }]}>{name}</Text>
          <Text style={[styles.presetValue, on && styles.presetValueOn]}>{value}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function EndButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.end, pressed && styles.endPressed]}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
    >
      <Text style={styles.endText}>{label}</Text>
    </Pressable>
  );
}

const MINI_H = 72;

/** 작은 무대 그림: 무대 아래 공간 · 돌출 무대까지 바로 보인다 (관객은 아래) */
function StageMini({ stage }: { stage: StageSpec }) {
  const floor = stageFloor(stage) as {
    viewBox: string;
    outline: string;
    front?: { x: number; y: number; w: number; h: number } | null;
  };
  // 무대가 크든 작든 선 굵기가 같게: 그림에서 1px 이 몇 칸인지
  const [, , w, h] = floor.viewBox.split(" ").map(Number);
  const px = Math.max(w / 100, h / MINI_H);
  return (
    <View style={styles.mini}>
      <Svg width="100%" height={MINI_H} viewBox={floor.viewBox} preserveAspectRatio="xMidYMid meet">
        {floor.front ? (
          <Rect
            x={floor.front.x}
            y={floor.front.y}
            width={floor.front.w}
            height={floor.front.h}
            fill={ink(0.05)}
            stroke={ink(0.3)}
            strokeWidth={px}
            strokeDasharray={[3 * px, 3 * px]}
          />
        ) : null}
        <Polygon points={floor.outline} fill={ink(0.14)} stroke={ink(0.55)} strokeWidth={1.2 * px} />
      </Svg>
      <Text style={styles.audience}>{t("관객")}</Text>
    </View>
  );
}

function ink(a: number) {
  return `rgba(236,236,238,${a})`;
}

// 13-dancers-stage-settings.css .fmStageSet
const styles = StyleSheet.create({
  card: { gap: 12, padding: 12, borderRadius: 16, backgroundColor: ink(0.05) },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 28 },
  title: { color: colors.text, fontSize: 14, fontWeight: "700" },
  count: { color: colors.textSub, fontWeight: "500" },
  meta: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"] },
  presets: { flexDirection: "row", gap: 6 },
  preset: { flex: 1, minWidth: 0, alignItems: "center", gap: 1, paddingVertical: 8, borderRadius: radius.md, backgroundColor: ink(0.06) },
  presetPressed: { backgroundColor: ink(0.14) },
  presetOn: { backgroundColor: colors.text },
  presetName: { color: colors.text, fontSize: 12, fontWeight: "700" },
  presetValue: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"] },
  presetValueOn: { color: colors.bg, opacity: 0.7 },
  pair: { flexDirection: "row", gap: 8 },
  cross: { gap: 8 },
  crossEnd: { alignSelf: "center", width: "32%", flexDirection: "row" },
  crossMid: { flexDirection: "row", alignItems: "center", gap: 8 },
  mini: { flex: 1.1, alignItems: "center", gap: 2 },
  audience: { color: colors.textSub, fontSize: 11 },
  slide: { gap: 6 },
  slideHead: { flexDirection: "row", justifyContent: "space-between" },
  slideValue: { color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  ends: { flexDirection: "row", justifyContent: "space-between" },
  end: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: ink(0.06) },
  endPressed: { backgroundColor: ink(0.16) },
  endText: { color: colors.textSub, fontSize: 11 },
  mark: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  markPressed: { opacity: 0.85 },
  markText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
  facing: { width: 132 },
  remove: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 4 },
  removeText: { color: colors.danger, fontSize: 13 },
});
