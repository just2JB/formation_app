import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg from "react-native-svg";
import { colors, radius } from "@/lib/theme";
import { MARK_COLORS, MARK_OBJECTS, MARK_SHAPES, MARK_SIZE_MAX, MARK_SIZE_MIN, markObject } from "@/model/formationModel";
import { t, type Words } from "@/model/i18n";
import type { StageMark } from "@/model/types";
import { MarkGlyph } from "../stage/MarkGlyph";

type Props = {
  tool: { shape: string; color: string };
  /** 고른 것의 모습 */
  selected: Pick<StageMark, "shape" | "color" | "rot" | "size"> | null;
  count: number;
  max: number;
  onShape: (shape: string) => void;
  onColor: (color: string) => void;
  onRotate: (deltaDeg: number) => void;
  onSize: (nextSize: number) => void;
  onRemove: () => void;
  onDone: () => void;
};

/**
 * 웹 MarkBar.jsx 이식:
 * 마킹(테이프) · 사물 편집 바. 고른 게 있으면 즉시 수정, 없으면 다음에 놓을 도구로 지정.
 */
export const MarkBar = memo(function MarkBar({
  tool,
  selected,
  count,
  max,
  onShape,
  onColor,
  onRotate,
  onSize,
  onRemove,
  onDone,
}: Props) {
  const current = selected ?? tool;
  const object: { label: Words } | null = markObject(current) ?? null;
  const objectKind = object != null;
  const isObject = Boolean(selected && markObject(selected));
  const size = selected?.size || 1;
  const shapes = objectKind ? MARK_OBJECTS : MARK_SHAPES;

  const hint = selected
    ? isObject
      ? t("고른 사물 · 무대에서 끌어서 옮기기")
      : t("고른 마킹 · 무대에서 끌어서 옮기기")
    : count >= max
      ? t("마킹 · 사물은 {n}개까지예요", { n: max })
      : t("{name} · 무대 빈 곳을 눌러서 추가", { name: object ? t(object.label) : t("마킹") });

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Text style={styles.hint} numberOfLines={1}>
          {hint}
        </Text>
        <Pressable style={styles.doneBtn} onPress={onDone}>
          <Text style={styles.doneText}>{t("완료")}</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <View style={styles.kindToggle}>
          {[
            { isObj: false, label: t("테이프"), first: MARK_SHAPES[0].value },
            { isObj: true, label: t("사물"), first: MARK_OBJECTS[0].value },
          ].map((k) => {
            const on = objectKind === k.isObj;
            return (
              <Pressable
                key={k.label}
                style={[styles.kindBtn, on && styles.kindBtnOn]}
                onPress={() => !on && onShape(k.first)}
              >
                <Text style={[styles.kindText, on && styles.kindTextOn]}>{k.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {shapes.map((s: { value: string; label: Words }) => {
          const on = current.shape === s.value;
          return (
            <Pressable
              key={s.value}
              style={[styles.shapeBtn, on && styles.shapeBtnOn]}
              onPress={() => onShape(s.value)}
            >
              <Svg width={18} height={18} viewBox="-0.45 -0.45 0.9 0.9">
                <MarkGlyph shape={s.value} color={on ? colors.bg : colors.text} strokeWidth={0.1} fit={0.75} />
              </Svg>
              {objectKind ? (
                <Text style={[styles.shapeLabel, on && { color: colors.bg }]}>{t(s.label)}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <View style={styles.colorsRow}>
          {MARK_COLORS.map((c: string) => {
            const on = current.color === c;
            return (
              <Pressable
                key={c}
                style={[styles.swatch, { backgroundColor: c }, on && styles.swatchOn]}
                onPress={() => onColor(c)}
              />
            );
          })}
        </View>

        {selected ? (
          <View style={styles.selTools}>
            <Pressable style={styles.stepBtn} onPress={() => onRotate(-15)}>
              <Text style={styles.stepText}>−15°</Text>
            </Pressable>
            <Text style={styles.valText}>{selected.rot || 0}°</Text>
            <Pressable style={styles.stepBtn} onPress={() => onRotate(15)}>
              <Text style={styles.stepText}>+15°</Text>
            </Pressable>

            {isObject ? (
              <>
                <Pressable
                  style={[styles.stepBtn, size <= MARK_SIZE_MIN && { opacity: 0.35 }]}
                  disabled={size <= MARK_SIZE_MIN}
                  onPress={() => onSize(Math.max(MARK_SIZE_MIN, Math.round((size - 0.25) * 4) / 4))}
                >
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <Text style={styles.valText}>×{size}</Text>
                <Pressable
                  style={[styles.stepBtn, size >= MARK_SIZE_MAX && { opacity: 0.35 }]}
                  disabled={size >= MARK_SIZE_MAX}
                  onPress={() => onSize(Math.min(MARK_SIZE_MAX, Math.round((size + 0.25) * 4) / 4))}
                >
                  <Text style={styles.stepText}>+</Text>
                </Pressable>
              </>
            ) : null}

            <Pressable style={[styles.stepBtn, styles.delBtn]} onPress={onRemove}>
              <Text style={[styles.stepText, { color: colors.danger }]}>{t("지우기")}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    gap: 8,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    gap: 8,
  },
  hint: { color: colors.textSub, fontSize: 12, flex: 1 },
  doneBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  doneText: { color: colors.bg, fontSize: 12, fontWeight: "700" },
  row: { paddingHorizontal: 12, gap: 6, alignItems: "center" },
  kindToggle: {
    flexDirection: "row",
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    padding: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kindBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  kindBtnOn: { backgroundColor: colors.surface2 },
  kindText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  kindTextOn: { color: colors.text },
  shapeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  shapeBtnOn: { backgroundColor: colors.text },
  shapeLabel: { color: colors.text, fontSize: 12, fontWeight: "600" },
  colorsRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  swatch: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: "transparent" },
  swatchOn: { borderColor: colors.text, transform: [{ scale: 1.15 }] },
  selTools: { flexDirection: "row", alignItems: "center", gap: 5, marginLeft: 10 },
  stepBtn: {
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  delBtn: { backgroundColor: "rgba(255,101,92,0.16)" },
  stepText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  valText: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"], minWidth: 28, textAlign: "center" },
});
