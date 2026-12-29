import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { STAGE_ZOOM_STEP, type StageViewStore } from "./stageView";
import { ZoomValue } from "./ZoomValue";

type Props = {
  view: StageViewStore;
  /** 3D 는 두 손가락으로 확대하고 숫자가 없다: 마지막 단추만 */
  flat?: boolean;
  /** 전체 보기 중 */
  full?: boolean;
  /** 아래에서 띄울 거리 (px) */
  lift?: number;
  /** 마지막 단추: 무대 전체 보기 (전체 보기 중이면 원래 화면으로) */
  onFull: () => void;
};

/** 무대 오른쪽 아래: 확대 · 축소와 전체 보기. 숫자를 누르면 처음 화면으로 (웹 .fmZoom) */
export const StageZoom = memo(function StageZoom({ view, flat = true, full = false, lift = 6, onFull }: Props) {
  const fullRef = useSpot("full");
  const zoomRef = useSpot("zoom");
  return (
    <View style={[styles.zoom, { bottom: lift }]}>
      {flat ? (
        <View ref={zoomRef} collapsable={false} style={styles.steps}>
          <Pressable style={styles.button} onPress={() => view.zoomBy(1 / STAGE_ZOOM_STEP)} accessibilityRole="button" accessibilityLabel={t("축소")}>
            <Ionicons name="remove" size={16} color={colors.text} />
          </Pressable>
          <Pressable style={styles.valueBox} onPress={view.reset} accessibilityHint={t("무대 전체 보기")}>
            <ZoomValue store={view} style={styles.value} />
          </Pressable>
          <Pressable style={styles.button} onPress={() => view.zoomBy(STAGE_ZOOM_STEP)} accessibilityRole="button" accessibilityLabel={t("확대")}>
            <Ionicons name="add" size={16} color={colors.text} />
          </Pressable>
        </View>
      ) : null}
      <Pressable
        ref={fullRef}
        style={[styles.button, full && styles.buttonOn]}
        onPress={onFull}
        accessibilityRole="button"
        accessibilityLabel={full ? t("원래 화면으로") : t("무대 전체 보기")}
      >
        <Ionicons name={full ? "contract-outline" : "scan-outline"} size={15} color={full ? colors.bg : colors.text} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  zoom: {
    position: "absolute",
    right: 6,
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  steps: { flexDirection: "row", alignItems: "center" },
  button: { width: 30, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  buttonOn: { backgroundColor: colors.text },
  valueBox: { height: 30, justifyContent: "center", borderRadius: radius.pill },
  value: {
    minWidth: 48,
    paddingHorizontal: 4,
    color: colors.text,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
});
