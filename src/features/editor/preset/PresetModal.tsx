import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { ChoreoDoc, Positions } from "@/model/types";
import { PresetDancers } from "./PresetDancers";
import { PresetPicker } from "./PresetPicker";
import { PresetPreview } from "./PresetPreview";
import { usePreset } from "./usePreset";

type Props = {
  doc: Pick<ChoreoDoc, "stage" | "dancers">;
  /** 앞 대형의 자리와 이름 */
  basePositions: Positions;
  baseLabel: string;
  flipped: boolean;
  /** 편집 화면이 3D 보기면 미리보기도 3D 로 시작한다 */
  view3d: boolean;
  /** 있으면 고른 사람만 배치 */
  onlyIds: string[] | null;
  onConfirm: (positions: Positions) => void;
  onClose: () => void;
};

/** 이보다 좁은 폰 가로에는 배치 세 장이 한 줄에 들어가지 않는다 */
const THREE_CARDS = 728;
/** 이보다 좁으면 아래에서 올라오는 시트, 넓으면 가운데 창 (웹 10-sheets.css @media (max-width: 599px)) */
const SHEET = 600;

/**
 * 프리셋 고르기: 미리보기와 고르기 칸을 PC · 패드 · 폰 가로에서는 나란히, 폰 세로에서는 위아래로 놓는다.
 * 폰 가로는 높이가 모자라 단추(취소 · 추가)를 제목 줄에 둔다.
 */
export function PresetModal({ doc, basePositions, baseLabel, flipped, view3d, onlyIds, onConfirm, onClose }: Props) {
  const { width, height, wide, land } = useEditorLayout();
  const bars = useBarInsets();
  const beside = wide || land;
  const centered = beside || width >= SHEET;
  const preset = usePreset({ doc, base: basePositions, onlyIds });
  const [dancersOpen, setDancersOpen] = useState(false);
  const { joined, only } = preset;
  const blocked = !preset.item || joined.length === 0;

  const buttons = (
    <>
      <Pressable style={[styles.button, beside && styles.buttonBeside, land && styles.buttonInHead]} onPress={onClose} accessibilityRole="button">
        <Text style={styles.buttonText}>{t("취소")}</Text>
      </Pressable>
      <Pressable
        style={[
          styles.button,
          styles.primary,
          beside && styles.primaryBeside,
          land && styles.buttonInHead,
          blocked && styles.off,
        ]}
        disabled={blocked}
        onPress={() => {
          onConfirm(preset.positions);
          onClose();
        }}
        accessibilityRole="button"
      >
        <Text style={[styles.buttonText, styles.primaryText]}>{only ? t("이렇게 배치") : t("이 대형 추가")}</Text>
      </Pressable>
    </>
  );

  // 가운데 창은 시스템 막대 · 노치를 뺀 자리 안에 (안드로이드 가로 화면은 조작 막대가 옆에 온다)
  const [padV, padH] = land ? [4, 12] : [16, 16];
  const around = {
    paddingTop: padV + bars.top,
    paddingBottom: padV + bars.bottom,
    paddingLeft: padH + bars.left,
    paddingRight: padH + bars.right,
  };
  const edge = land ? 24 : 32;
  const frame: ViewStyle = centered
    ? { ...FIT, width: Math.min(980, width - edge), height: Math.min(720, height - edge), borderRadius: 22 }
    : { width: "100%", height: Math.round(height * 0.94), borderTopLeftRadius: 22, borderTopRightRadius: 22 };

  return (
    <Modal visible transparent animationType={centered ? "fade" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <View style={[styles.backdrop, centered ? [styles.backdropCenter, around] : styles.backdropBottom]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.window, frame]}>
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{only ? t("고른 사람 프리셋 배치") : t("프리셋으로 대형 추가")}</Text>
              <Text style={styles.titleCount}>{t("{n}명 참여", { n: joined.length })}</Text>
            </View>
            {land ? (
              buttons
            ) : (
              <Pressable style={styles.close} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("닫기")}>
                <Ionicons name="close" size={19} color={colors.text} />
              </Pressable>
            )}
          </View>

          {doc.dancers.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{t("아직 댄서가 없어요")}</Text>
            </View>
          ) : (
            <View style={[styles.body, beside && styles.bodyBeside]}>
              <PresetPreview
                doc={doc}
                preset={preset}
                base={basePositions}
                baseLabel={baseLabel}
                flipped={flipped}
                view3d={view3d}
                beside={beside}
              />
              <ScrollView style={styles.controls} contentContainerStyle={styles.controlsIn} showsVerticalScrollIndicator={false}>
                {dancersOpen ? (
                  <PresetDancers preset={preset} dancers={doc.dancers} onBack={() => setDancersOpen(false)} />
                ) : (
                  <>
                    <View style={styles.box}>
                      <PresetPicker preset={preset} pairs={land && width < THREE_CARDS} />
                    </View>
                    {only ? null : (
                      <Pressable style={[styles.box, styles.more]} onPress={() => setDancersOpen(true)} accessibilityRole="button">
                        <View style={styles.moreText}>
                          <Text style={styles.moreTitle}>{t("댄서 설정")}</Text>
                          <Text style={styles.moreNow}>
                            {[
                              t("{at}/{all}명 참여", { at: joined.length, all: doc.dancers.length }),
                              t("센터 {name}", { name: preset.center?.name ?? t("자동") }),
                            ].join(" · ")}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textSub} />
                      </Pressable>
                    )}
                  </>
                )}
              </ScrollView>
            </View>
          )}

          {land ? null : (
            <View style={[styles.foot, beside && styles.footBeside, !centered && { paddingBottom: 12 + bars.bottom }]}>{buttons}</View>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** 가운데 창: 여백을 뺀 자리보다 커지지 않게 */
const FIT = { maxWidth: "100%", maxHeight: "100%" } as const;

// 16-preset.css · 21-landscape.css
const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.62)" },
  backdropCenter: { alignItems: "center", justifyContent: "center" },
  backdropBottom: { justifyContent: "flex-end" },
  window: { backgroundColor: colors.bg, borderWidth: 1, borderColor: "rgba(236,236,238,0.08)", overflow: "hidden" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 18,
    paddingRight: 10,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "baseline", gap: 8, flex: 1 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  titleCount: { color: colors.textSub, fontSize: 13 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(236,236,238,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { color: colors.textSub, fontSize: 15 },
  body: { flex: 1, flexDirection: "column" },
  bodyBeside: { flexDirection: "row" },
  controls: { flex: 1 },
  controlsIn: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 14, gap: 10 },
  box: { backgroundColor: colors.surface, borderRadius: 18, padding: 14, gap: 10 },
  more: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  moreText: { flex: 1, gap: 3 },
  moreTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  moreNow: { color: colors.textSub, fontSize: 12 },
  foot: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.06)",
  },
  footBeside: { justifyContent: "flex-end" },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.08)",
    alignItems: "center",
  },
  buttonBeside: { flex: 0, minWidth: 110 },
  buttonInHead: { flexGrow: 0, flexShrink: 0, flexBasis: "auto", minWidth: 0, paddingVertical: 8 },
  primary: { flex: 2, backgroundColor: colors.text },
  primaryBeside: { flex: 0, minWidth: 160 },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  primaryText: { color: colors.bg },
  off: { opacity: 0.4 },
});
