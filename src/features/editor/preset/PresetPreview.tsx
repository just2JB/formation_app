import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors, radius } from "@/lib/theme";
import { SPACING_PRESETS } from "@/model/formationModel";
import { t, type Words } from "@/model/i18n";
import { fixedFrames } from "@/model/stageFrames";
import type { ChoreoDoc, Positions } from "@/model/types";
import { Stage } from "../stage/Stage";
import { StageZoom } from "../stage/StageZoom";
import { createStageView } from "../stage/stageView";
import { Formation3DView } from "../stage3d/Formation3DView";
import type { PresetDraft } from "./usePreset";

const NOBODY: string[] = [];
const noop = () => {};

/** 무대 왼쪽 아래: 간격 좁히기 · 넓히기. 숫자를 누르면 원래대로 */
function SpacingPill({ spacing }: { spacing: PresetDraft["spacing"] }) {
  const step = (by: 1 | -1, icon: "contract-outline" | "expand-outline", label: string, enabled: boolean) => (
    <Pressable
      style={[styles.spreadButton, !enabled && styles.off]}
      disabled={!enabled}
      onPress={() => spacing.step(by)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={15} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={styles.spread}>
      {step(-1, "contract-outline", t("간격 좁히기"), spacing.canNarrow)}
      <Pressable
        style={styles.spreadValue}
        disabled={spacing.original}
        onPress={spacing.reset}
        accessibilityRole="button"
        accessibilityLabel={t("간격 {label}, 누르면 원래대로", { label: spacing.label })}
      >
        <Text style={[styles.spreadText, spacing.original && styles.faint]}>{spacing.label}</Text>
      </Pressable>
      {step(1, "expand-outline", t("간격 넓히기"), spacing.canWiden)}
    </View>
  );
}

type Props = {
  doc: Pick<ChoreoDoc, "stage" | "dancers">;
  preset: PresetDraft;
  base: Positions;
  baseLabel: string;
  flipped: boolean;
  /** 3D 로 시작 */
  view3d: boolean;
  /** 고르기 칸과 나란히 놓였다 (PC · 패드 · 폰 가로) */
  beside: boolean;
};

/** 프리셋 창의 미리보기: 실제 무대에 놓인 모습 · 간격 · 앞 대형과 비교. 사람을 누르면 센터가 된다 */
export function PresetPreview({ doc, preset, base, baseLabel, flipped, view3d, beside }: Props) {
  const [show3d, setShow3d] = useState(view3d);
  const [compare, setCompare] = useState(true);
  const [view] = useState(createStageView);
  const { item, positions, spacing } = preset;
  const frames = useMemo(() => fixedFrames(positions), [positions]);
  const centerId = preset.center?.id;
  const selectedIds = useMemo(() => (centerId ? [centerId] : NOBODY), [centerId]);
  const pickCenter = useEvent(preset.pickCenter);
  const pickFirst = useEvent((ids: string[]) => preset.pickCenter(ids[0] ?? null));
  const ghost = compare ? base : null;

  return (
    <View style={[styles.preview, beside && styles.previewBeside]}>
      <View style={[styles.stage, beside ? styles.stageBeside : styles.stageAbove]}>
        {show3d ? (
          <Formation3DView
            stage={doc.stage}
            dancers={doc.dancers}
            frames={frames}
            ghost={ghost}
            selectedIds={selectedIds}
            onSelect={pickCenter}
          />
        ) : (
          <Stage
            stage={doc.stage}
            dancers={doc.dancers}
            frames={frames}
            ghost={ghost}
            curves={null}
            selectedIds={selectedIds}
            view={view}
            flipped={flipped}
            editable={false}
            multiSelectMode={false}
            onSelectionChange={pickFirst}
            onDragMove={noop}
            onDragEnd={noop}
          />
        )}
        <Pressable
          style={[styles.toggle3d, show3d && styles.on]}
          onPress={() => setShow3d((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ selected: show3d }}
          accessibilityLabel={t("3D 로 보기")}
        >
          <Ionicons name="cube-outline" size={13} color={show3d ? colors.bg : colors.text} />
          <Text style={[styles.toggle3dText, show3d && styles.onText]}>3D</Text>
        </Pressable>
        {show3d ? null : <StageZoom view={view} onFull={view.reset} />}
        <SpacingPill spacing={spacing} />
      </View>

      {spacing.even ? (
        <View style={styles.gaps}>
          {SPACING_PRESETS.map(({ label, value }: { label: Words; value: number }) => {
            const on = spacing.gap === value;
            return (
              <Pressable
                key={value}
                style={[styles.gap, on && styles.on]}
                onPress={() => spacing.setGap(on ? null : value)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.gapText, on && styles.onText]}>{t(label)}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.caption}>
        <Text style={styles.captionText} numberOfLines={1}>
          {compare ? <Text style={styles.captionFrom}>{baseLabel} → </Text> : null}
          <Text style={styles.captionName}>{item ? [item.presetLabel, item.label].filter(Boolean).join(" · ") : "—"}</Text>
        </Text>
        <Pressable
          style={[styles.compare, compare && styles.on]}
          onPress={() => setCompare((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ selected: compare }}
        >
          <Text style={[styles.compareText, compare && styles.onText]}>{t("이전 대형과 비교")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// 16-preset.css
const styles = StyleSheet.create({
  preview: { paddingHorizontal: 12, paddingBottom: 10, gap: 8 },
  previewBeside: { flex: 1.15, paddingLeft: 12, paddingRight: 6, paddingBottom: 12 },
  stage: { borderRadius: 18, overflow: "hidden", backgroundColor: colors.surface, position: "relative" },
  stageBeside: { flex: 1 },
  stageAbove: { height: 220 },
  on: { backgroundColor: colors.text },
  onText: { color: colors.bg },
  off: { opacity: 0.35 },
  faint: { color: colors.textSub },
  toggle3d: {
    position: "absolute",
    right: 6,
    top: 6,
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  toggle3dText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  spread: {
    position: "absolute",
    left: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  spreadButton: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  spreadValue: { minWidth: 42, height: 28, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  spreadText: { color: colors.text, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  gaps: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  gap: { height: 28, paddingHorizontal: 9, borderRadius: radius.pill, justifyContent: "center" },
  gapText: { color: colors.text, fontSize: 11.5, fontWeight: "600" },
  caption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  captionText: { flex: 1, fontSize: 13.5 },
  captionFrom: { color: colors.textSub, fontSize: 13 },
  captionName: { color: colors.text, fontWeight: "700" },
  compare: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.07)" },
  compareText: { color: colors.textSub, fontSize: 12, fontWeight: "600" },
});
