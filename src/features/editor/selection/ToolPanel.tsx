import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PopMenu } from "@/components/PopMenu";
import { Reveal } from "@/components/Reveal";
import { Slider } from "@/components/Slider";
import { colors, radius } from "@/lib/theme";
import { SPACING_PRESETS, STAGE_CENTER } from "@/model/formationModel";
import { k, t, type Words } from "@/model/i18n";
import type { Dancer } from "@/model/types";
import type { BarVariant } from "./BarButton";
import type { SelectionTool } from "./useSelectionTool";

const SPACING_STEP = 0.05;
/** 끄는 동안의 사이 값. 놓으면 가까운 칸으로 간다 */
const ROTATE_STEP = 0.05;

const ALIGN_MODES = [
  { mode: "row", label: k("가로 한 줄") },
  { mode: "column", label: k("세로 한 줄") },
  { mode: "spreadX", label: k("가로 간격 맞춤") },
  { mode: "spreadY", label: k("세로 간격 맞춤") },
];

type OptionProps = { label: string; on?: boolean; outlined?: boolean; fill?: boolean; onPress: () => void };

/** 글자만 있는 알약 단추 (정렬 · 간격 고르게 · 발안발 등) */
const Option = ({ label, on, outlined, fill, onPress }: OptionProps) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => [
      styles.option,
      fill && styles.fill,
      outlined && styles.outlined,
      on && styles.optionOn,
      pressed && styles.optionPressed,
    ]}
  >
    <Text style={[styles.optionText, on && styles.optionOnText]} numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);

/** 회전 한 칸 단추 */
const StepButton = ({ label, back, narrow, onPress }: { label: string; back?: boolean; narrow: boolean; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={({ pressed }) => [styles.step, narrow && styles.stepNarrow, pressed && styles.stepPressed]}
  >
    <Ionicons name="refresh-outline" size={17} color={colors.text} style={back ? styles.mirror : undefined} />
  </Pressable>
);

/** 간격을 바꿀 때 제자리에 둘 것: 무대 중앙이나 고른 사람 하나 */
function AnchorPicker({ people, value, onPick }: { people: Dancer[]; value: string | null; onPick: (id: string) => void }) {
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const items = [{ id: STAGE_CENTER, name: t("무대 중앙") }, ...people];
  const chosen = (items.find((one) => one.id === value) ?? people[0])?.name;
  return (
    <View style={styles.anchor}>
      <Text style={styles.anchorLabel}>{t("기준")}</Text>
      <Pressable
        ref={boxRef}
        style={styles.anchorBox}
        onPress={() => boxRef.current?.measure((_x, _y, w, _h, left, top) => setMenu({ x: left + w / 2, y: top }))}
        accessibilityRole="button"
        accessibilityLabel={t("간격 기준")}
        aria-valuetext={chosen}
      >
        <Text style={styles.anchorText} numberOfLines={1}>
          {chosen}
        </Text>
        <Ionicons name="chevron-down" size={11} color={colors.textSub} />
      </Pressable>
      {menu ? (
        <PopMenu
          x={menu.x}
          y={menu.y}
          label={t("간격 기준")}
          title={t("간격 기준")}
          items={items.map(({ id, name }) => ({ key: id, label: name, checked: id === value, onPress: () => onPick(id) }))}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </View>
  );
}

type Props = {
  tool: SelectionTool;
  people: Dancer[];
  variant: BarVariant;
  /** 좁은 화면(< 600): 정렬 단추는 줄을 바꾸고, 회전 단추는 작게 */
  narrow: boolean;
};

/** 고른 사람 막대 위에 열리는 세부 조절: 간격 · 회전 슬라이더, 정렬 단추 */
export function ToolPanel({ tool, people, variant, narrow }: Props) {
  const { active, label } = tool;
  if (!active) return null;
  const docked = variant === "dock" || variant === "strip";
  const raised = variant === "strip" ? styles.raised : null;

  if (active.kind === "align") {
    const options = ALIGN_MODES.map(({ mode, label: name }) => (
      <Option key={mode} label={t(name)} fill={variant === "dock"} onPress={() => tool.align(mode)} />
    ));
    if (variant === "dock") {
      return (
        <Reveal from={-4} ms={140} style={styles.dockAlign}>
          <View style={styles.alignRow}>{options.slice(0, 2)}</View>
          <View style={styles.alignRow}>{options.slice(2)}</View>
        </Reveal>
      );
    }
    if (variant === "strip") {
      return (
        <Reveal from={-4} ms={140} style={[styles.stripAlign, raised]}>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stripAlignRow}
          >
            {options}
          </ScrollView>
        </Reveal>
      );
    }
    return (
      <Reveal from={-4} ms={140} style={[styles.floatAlign, narrow && styles.floatAlignWrap]}>
        {options}
      </Reveal>
    );
  }

  if (active.kind === "spacing") {
    return (
      <Reveal from={-4} ms={140} style={[styles.spacing, docked ? styles.docked : styles.floatSpacing, raised]}>
        <View style={styles.line}>
          <Text style={styles.name}>{t("간격")}</Text>
          <Slider
            style={styles.range}
            value={active.value}
            min={tool.range?.min}
            max={tool.range?.max}
            step={SPACING_STEP}
            onChange={tool.slide}
            onEnd={tool.slideEnd}
            label={t("옆 사람과의 간격")}
          />
          <Text style={[styles.value, styles.spacingValue]}>{label}</Text>
        </View>
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.spacingOptions}
        >
          <AnchorPicker people={people} value={active.anchor} onPick={tool.pickAnchor} />
          {tool.lineup === "uneven" ? <Option label={t("간격 고르게")} outlined onPress={tool.evenOut} /> : null}
          {tool.lineup === "even" ? (
            <View style={styles.presets} accessibilityLabel={t("간격 바로 정하기")}>
              {SPACING_PRESETS.map((p: { label: Words; value: number }) => (
                <Option
                  key={p.value}
                  label={t(p.label)}
                  on={Math.abs(active.value - p.value) < 0.01}
                  onPress={() => tool.setValue(p.value)}
                />
              ))}
            </View>
          ) : null}
        </ScrollView>
      </Reveal>
    );
  }

  return (
    <Reveal
      from={-4}
      ms={140}
      style={[styles.rotate, docked ? styles.docked : styles.floatRotate, variant === "mini" && styles.miniRotate, raised]}
    >
      <StepButton label={t("반시계 방향으로 한 칸")} back narrow={narrow} onPress={() => tool.turn(-1)} />
      <Slider
        style={styles.range}
        value={active.value}
        min={-people.length}
        max={people.length}
        step={ROTATE_STEP}
        onChange={tool.slide}
        onEnd={tool.slideEnd}
        label={t("회전 칸 수")}
      />
      <Text style={styles.value}>{label}</Text>
      <StepButton label={t("시계 방향으로 한 칸")} narrow={narrow} onPress={() => tool.turn(1)} />
    </Reveal>
  );
}

const FLOAT_SURFACE = { backgroundColor: "rgba(24,24,26,0.94)", borderWidth: 1, borderColor: "rgba(236,236,238,0.1)" };

// 12-selection.css · 23-mobile-selection.css .fmSelBar__slider
const styles = StyleSheet.create({
  /* 상자: 아래 칸(docked) · 무대 위에 뜬 것(float) */
  docked: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(236,236,238,0.06)" },
  // 띠 위에 뜰 때: 면 색 바탕 + 옅은 테두리와 그림자
  raised: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "rgba(24,24,26,0.94)",
    boxShadow: "0 0 0 1px rgba(236,236,238,0.1), 0 12px 28px -14px rgba(0,0,0,0.6)",
  },
  spacing: { gap: 4 },
  floatSpacing: {
    ...FLOAT_SURFACE,
    width: "100%",
    maxWidth: 420,
    paddingTop: 6,
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderRadius: 18,
  },
  rotate: { flexDirection: "row", alignItems: "center", gap: 8 },
  floatRotate: {
    ...FLOAT_SURFACE,
    width: "100%",
    maxWidth: 360,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
  },
  miniRotate: { maxWidth: "100%", paddingVertical: 3, paddingHorizontal: 8 },
  dockAlign: { gap: 4, padding: 4, borderRadius: 14, backgroundColor: "rgba(236,236,238,0.06)" },
  alignRow: { flexDirection: "row", gap: 4 },
  stripAlign: { padding: 4, borderRadius: 14 },
  stripAlignRow: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  floatAlign: { ...FLOAT_SURFACE, flexDirection: "row", alignItems: "center", gap: 4, padding: 4, borderRadius: radius.pill },
  floatAlignWrap: { flexWrap: "wrap", justifyContent: "center", borderRadius: 22, maxWidth: "100%" },

  /* 안에 든 것 */
  line: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  name: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  range: { flex: 1, minWidth: 100, height: 28 },
  value: {
    minWidth: 72,
    textAlign: "right",
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  spacingValue: { minWidth: 52 },
  spacingOptions: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  presets: { flexDirection: "row", gap: 2 },
  step: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(236,236,238,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNarrow: { width: 28, height: 28, borderRadius: 14 },
  stepPressed: { backgroundColor: "rgba(236,236,238,0.13)" },
  mirror: { transform: [{ scaleX: -1 }] },
  anchor: { flexDirection: "row", alignItems: "center", gap: 4 },
  anchorLabel: { color: colors.textSub, fontSize: 12 },
  anchorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: 96,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },
  anchorText: { flexShrink: 1, color: colors.text, fontSize: 12 },
  option: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  fill: { flex: 1 },
  outlined: { borderWidth: 1, borderColor: colors.textSub },
  optionOn: { backgroundColor: colors.text },
  optionPressed: { backgroundColor: "rgba(236,236,238,0.14)" },
  optionText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  optionOnText: { color: colors.bg },
});
