import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { ViewOptions } from "./hooks/useViewOptions";
import { DismissZone } from "./ui/DismissZone";

type Props = {
  editMode: boolean;
  view: ViewOptions;
  /** 칸에 맞추기 */
  snap: boolean;
  onSnap: () => void;
  /** 다중 선택 */
  adding: boolean;
  onAdding: () => void;
  land: boolean;
  onDismiss: () => void;
};

/**
 * 무대 위 도구 줄 (웹 .fmTools). 앞의 셋은 두 모드가 같은 자리이고, 뒤의 둘만 모드에 따라 바뀐다.
 * 마킹 중에도 그대로 있다 (칸에 맞추기를 마킹 중에도 바꿀 수 있게).
 */
export const StageTools = memo(function StageTools({ editMode, view, snap, onSnap, adding, onAdding, land, onDismiss }: Props) {
  const { toggle } = view;
  return (
    <DismissZone onDismiss={onDismiss}>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={[styles.row, land && styles.rowLand]}
      >
        <Tool icon="cube-outline" label="3D" on={view.view3d} onPress={toggle.view3d} />
        <Tool icon="layers-outline" label={t("이전 대형#보기")} on={view.ghost} onPress={toggle.ghost} />
        <Tool icon="arrow-forward-circle-outline" label={t("다음 대형#보기")} on={view.next} onPress={toggle.next} />
        {editMode ? (
          <>
            <Tool icon="grid-outline" label={t("칸에 맞추기")} on={snap} onPress={onSnap} />
            <Tool icon="checkmark-done-outline" label={t("다중 선택")} on={adding} onPress={onAdding} />
          </>
        ) : (
          <>
            <Tool icon="swap-horizontal-outline" label={t("좌우 반전")} on={view.mirrored} onPress={toggle.mirrored} />
            <Tool icon="swap-vertical-outline" label={t("관객 위로")} on={view.flipped} onPress={toggle.flipped} />
          </>
        )}
      </ScrollView>
    </DismissZone>
  );
});

type ToolProps = { icon: keyof typeof Ionicons.glyphMap; label: string; on: boolean; onPress: () => void };

function Tool({ icon, label, on, onPress }: ToolProps) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tool, on && styles.toolOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Ionicons name={icon} size={14} color={on ? colors.bg : colors.text} />
      <Text style={[styles.text, on && styles.textOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, maxHeight: 46 },
  row: { paddingHorizontal: 12, paddingVertical: 7, gap: 6, alignItems: "center" },
  rowLand: { paddingTop: 4, paddingBottom: 2 },
  // 옅게 채운 알약, 켜지면 흰 바탕 + 검정 글자
  tool: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  toolOn: { backgroundColor: colors.text },
  text: { color: colors.text, fontSize: 12, fontWeight: "600" },
  textOn: { color: colors.bg, fontWeight: "700" },
});
